# 11. Performance Architecture — 10k RPS

> Цель: обеспечить стабильные **≥10,000 requests/sec** на `POST /verify` при сотнях одновременных гейтов.

---

## Анализ bottleneck'ов текущей архитектуры

### Текущий throughput (baseline estimate)

```
POST /verify (одна нода NestJS + PostgreSQL):
  Ed25519 verify:         ~0.05ms  (tweetnacl, CPU-bound)
  JSON parse + validate:  ~0.1ms
  Redis nonce check:      ~0.3ms   (network round-trip)
  DB: SELECT FOR UPDATE:  ~1-3ms   (row lock + disk IO)
  DB: UPDATE ticket:      ~0.5-1ms
  DB: INSERT scan_log:    ~0.5-1ms
  DB: COMMIT:             ~0.5ms
  ─────────────────────────────────
  Total:                  ~3-6ms per request
  
  Single instance:        ~170-330 RPS
  Connection pool (20):   ~3,000-6,000 RPS
```

**Вывод:** одна нода NestJS + PostgreSQL при 20 DB-соединениях даёт ~3-6k RPS. Для 10k нужна **оптимизация на каждом уровне**.

### Главные bottleneck'и

| # | Bottleneck | Влияние | Почему |
|---|-----------|---------|--------|
| 1 | `SELECT ... FOR UPDATE` | 🔴 Critical | Row-level lock = serialization. При 10k RPS на один билет — очередь |
| 2 | `INSERT INTO scan_logs` | 🟡 High | Synchronous вставка в каждом verify, write amplification |
| 3 | PostgreSQL connections | 🟡 High | Дефолт max_connections = 100. Каждый verify = connection hold ~3-5ms |
| 4 | Nonce check (Redis) | 🟢 Medium | Redis: ~100k ops/sec, не bottleneck |
| 5 | Ed25519 verify (CPU) | 🟢 Medium | tweetnacl: ~15k verifies/sec на одном ядре |
| 6 | Node.js event loop | 🟢 Medium | CPU-bound crypto может блокировать event loop |

---

## Стратегия: 5 уровней оптимизации

### Level 1: Async Scan Logs (3k → 6k RPS)

**Проблема:** синхронная вставка в `scan_logs` в каждой verify-транзакции.

**Решение:** вынести scan_log запись из транзакции в асинхронную очередь.

```typescript
// БЫЛО: всё в одной транзакции
await prisma.$transaction([
  prisma.ticket.update(...),         // mark used
  prisma.scanLog.create(...),        // ← bottleneck
]);

// СТАЛО: scan_log → асинхронная запись
await prisma.ticket.update(...);     // mark used (быстрая TX)

// Асинхронно, через BullMQ / в memory buffer
this.scanLogBuffer.push(scanLogData);
// Flush buffer каждые 100ms или каждые 100 записей
```

```typescript
import { Injectable } from '@nestjs/common';

@Injectable()
export class ScanLogBufferService {
  private buffer: ScanLogData[] = [];
  private readonly FLUSH_SIZE = 100;
  private readonly FLUSH_INTERVAL_MS = 100;

  constructor(private prisma: PrismaService) {
    setInterval(() => this.flush(), this.FLUSH_INTERVAL_MS);
  }

  push(data: ScanLogData): void {
    this.buffer.push(data);
    if (this.buffer.length >= this.FLUSH_SIZE) {
      this.flush();
    }
  }

  private async flush(): Promise<void> {
    if (this.buffer.length === 0) return;

    const batch = this.buffer.splice(0, this.buffer.length);
    
    // Batch INSERT — одна SQL-операция вместо 100
    await this.prisma.scanLog.createMany({ data: batch });
  }
}
```

**Выигрыш:** убираем ~1ms INSERT из критического пути. Verify TX = только SELECT+UPDATE (~2-3ms).

---

### Level 2: Optimistic Locking вместо `SELECT FOR UPDATE` (6k → 10k RPS)

**Проблема:** `SELECT ... FOR UPDATE` создаёт row-level lock. При 10k RPS на популярные билеты — очередь.

**Решение:** заменить pessimistic lock на **optimistic locking** с version counter.

```sql
-- Добавить version column
ALTER TABLE tickets ADD COLUMN version INTEGER DEFAULT 1;
```

```typescript
// Optimistic verify: без SELECT FOR UPDATE
async verifyTicket(ticketId: string): Promise<VerifyResult> {
  // 1. Читаем без блокировки
  const ticket = await this.prisma.ticket.findUnique({
    where: { id: ticketId },
  });

  if (!ticket) return { result: 'invalid', reason: 'Not found' };
  
  // 2. Все проверки (status, entry_count, wallet, etc.)
  if (ticket.status !== 'active') {
    return { result: ticket.status as any, reason: `Ticket ${ticket.status}` };
  }
  if (ticket.maxEntries > 0 && ticket.entryCount >= ticket.maxEntries) {
    return { result: 'used', reason: 'Max entries reached' };
  }

  // 3. Optimistic update: обновляем ТОЛЬКО если version не изменился
  const updated = await this.prisma.$executeRaw`
    UPDATE tickets 
    SET entry_count = entry_count + 1,
        status = CASE 
          WHEN entry_count + 1 >= ${ticket.maxEntries} AND ${ticket.maxEntries} > 0 
          THEN 'used' ELSE status 
        END,
        used_at = CASE 
          WHEN entry_count + 1 >= ${ticket.maxEntries} AND ${ticket.maxEntries} > 0 
          THEN NOW() ELSE used_at 
        END,
        version = version + 1,
        updated_at = NOW()
    WHERE id = ${ticketId} 
      AND version = ${ticket.version}
      AND status = 'active'
  `;

  if (updated === 0) {
    // Кто-то обновил раньше — retry или conflict
    return { result: 'used', reason: 'Concurrent scan conflict' };
  }

  // 4. Async scan log
  this.scanLogBuffer.push({ ticketId, result: 'valid', ... });

  return { result: 'valid', ticket: { ... } };
}
```

**Выигрыш:** нет row lock = параллельные reads, конфликт только на concurrent writes для **одного и того же** билета (очень редко при нормальной работе).

---

### Level 3: Read Replica + Connection Pooling (горизонтальное масштабирование)

```
                    ┌─────────────────┐
                    │   PgBouncer     │
                    │ (connection     │
                    │  pooler)        │
                    └──┬───────────┬──┘
                       │           │
              ┌────────▼──┐  ┌────▼──────────┐
              │ PG Primary │  │ PG Read       │
              │ (writes)   │  │ Replica       │
              │            │  │ (reads)       │
              └────────────┘  └───────────────┘
```

**Конфигурация:**

```typescript
// prisma/schema.prisma — datasource с replica
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")           // primary (writes)
}

// В NestJS: отдельный read-only PrismaClient
@Injectable()
export class ReadReplicaService {
  private readClient: PrismaClient;

  constructor() {
    this.readClient = new PrismaClient({
      datasources: {
        db: { url: process.env.DATABASE_READ_REPLICA_URL },
      },
    });
  }

  // Все SELECT запросы (ticket lookup до verify) идут в replica
  async findTicket(id: string) {
    return this.readClient.ticket.findUnique({ where: { id } });
  }
}
```

**PgBouncer config:**

```ini
[databases]
ticketing = host=pg-primary port=5432 dbname=ticketing
ticketing_ro = host=pg-replica port=5432 dbname=ticketing

[pgbouncer]
pool_mode = transaction         # важно для SELECT FOR UPDATE
max_client_conn = 1000
default_pool_size = 50
reserve_pool_size = 10
```

**Выигрыш:** 1000+ клиентских соединений при 50 реальных PG connections. Read queries (ticket lookup) не нагружают primary.

---

### Level 4: In-Memory Ticket Cache (Redis) (10k → 25k+ RPS)

**Идея:** для `POST /verify` основная часть времени уходит на DB read. Горячие билеты активного ивента можно кешировать в Redis.

```typescript
@Injectable()
export class TicketCacheService {
  constructor(private redis: Redis) {}

  private key(ticketId: string) {
    return `ticket:${ticketId}`;
  }

  async getTicket(ticketId: string): Promise<CachedTicket | null> {
    const data = await this.redis.get(this.key(ticketId));
    return data ? JSON.parse(data) : null;
  }

  async setTicket(ticket: CachedTicket, ttl = 300): Promise<void> {
    await this.redis.setex(
      this.key(ticket.id),
      ttl,
      JSON.stringify(ticket),
    );
  }

  async invalidate(ticketId: string): Promise<void> {
    await this.redis.del(this.key(ticketId));
  }
}
```

**Verify flow с кешем:**

```
1. Redis: GET ticket:{tid}
   ├─ HIT → проверки в памяти (0.1ms)
   └─ MISS → DB SELECT → Redis SET (cache miss penalty)

2. Optimistic UPDATE в DB (только запись)
3. Redis: invalidate ticket:{tid}  (или update entry_count)
4. Async scan_log → buffer
```

**Выигрыш:** Redis GET = ~0.1ms vs DB SELECT = ~1-3ms. При 95% cache hit — средний latency ~0.5ms per verify.

---

### Level 5: Horizontal Scaling (25k → 100k+ RPS)

```
                         ┌─────────────┐
            ┌───────────▶│   Node #1   │──┐
            │            │  (NestJS)   │  │
┌───────────┤            └─────────────┘  │      ┌──────────┐
│  Nginx /  │            ┌─────────────┐  ├─────▶│ Redis    │
│  HAProxy  ├───────────▶│   Node #2   │──┤      │ (nonce + │
│  (L7 LB)  │            │  (NestJS)   │  │      │  cache)  │
└───────────┤            └─────────────┘  │      └──────────┘
            │            ┌─────────────┐  │      ┌──────────┐
            └───────────▶│   Node #3   │──┤      │ PgBouncer│
                         │  (NestJS)   │  │      │    ↓     │
                         └─────────────┘  │      │ PG + Rep │
                                          │      └──────────┘
                                          │      ┌──────────┐
                                          └─────▶│ BullMQ   │
                                                 │ (scan    │
                                                 │  logs)   │
                                                 └──────────┘
```

**Nginx config (upstream + sticky по gateId):**

```nginx
upstream verify_backend {
    # Consistent hashing by gateId для лучшего cache affinity
    hash $arg_gateId consistent;
    
    server node1:3001;
    server node2:3001;
    server node3:3001;
    
    keepalive 100;
}

server {
    location /api/v1/verify {
        proxy_pass http://verify_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        
        # Timeouts для high-throughput
        proxy_connect_timeout 1s;
        proxy_read_timeout 5s;
    }
}
```

**Расчёт capacity:**

| Нод | RPS per node | Total RPS |
|-----|-------------|-----------|
| 1 | ~3,000 (baseline) | 3,000 |
| 1 + Level 1-2 | ~8,000 | 8,000 |
| 1 + Level 1-4 | ~25,000 | 25,000 |
| 3 + Level 1-4 | ~25,000 × 3 | **75,000** |
| 5 + Level 1-4 | ~25,000 × 5 | **125,000** |

---

## Ed25519 — CPU оптимизация

tweetnacl делает ~15k verifies/sec на одном ядре. При 10k RPS с CPU headroom:

```typescript
// Вариант A: Worker Threads (Node.js built-in)
import { Worker, isMainThread, parentPort } from 'worker_threads';

// verify-worker.ts
if (!isMainThread) {
  parentPort!.on('message', ({ message, sig, pubkey }) => {
    const valid = nacl.sign.detached.verify(message, sig, pubkey);
    parentPort!.postMessage({ valid });
  });
}

// verify.service.ts — pool из workers
@Injectable()
export class CryptoWorkerPool {
  private workers: Worker[] = [];
  private roundRobin = 0;

  constructor() {
    const numWorkers = Math.max(2, os.cpus().length - 2);
    for (let i = 0; i < numWorkers; i++) {
      this.workers.push(new Worker('./verify-worker.js'));
    }
  }

  async verify(message: Buffer, sig: Buffer, pubkey: Buffer): Promise<boolean> {
    const worker = this.workers[this.roundRobin++ % this.workers.length];
    return new Promise((resolve) => {
      worker.once('message', ({ valid }) => resolve(valid));
      worker.postMessage({ message, sig, pubkey });
    });
  }
}
```

```typescript
// Вариант B: @noble/ed25519 (быстрее tweetnacl, WASM-friendly)
import * as ed25519 from '@noble/ed25519';

// ~30k verifies/sec (2x faster than tweetnacl)
const isValid = await ed25519.verifyAsync(sig, message, pubkey);
```

**Рекомендация:** использовать `@noble/ed25519` (v2+) — в 2x быстрее tweetnacl, async-friendly, аудитированная cryptography.

---

## PostgreSQL tuning для 10k+ RPS

```sql
-- postgresql.conf (для 4 CPU / 8 GB RAM сервера)
shared_buffers = '2GB'                    -- 25% от RAM
effective_cache_size = '6GB'              -- 75% от RAM
work_mem = '64MB'
maintenance_work_mem = '512MB'

-- WAL (для high write throughput)
wal_level = 'replica'
max_wal_size = '4GB'
min_wal_size = '1GB'
checkpoint_completion_target = 0.9
wal_compression = on

-- Connections (через PgBouncer)
max_connections = 100                      -- PgBouncer handles client connections

-- Performance
random_page_cost = 1.1                    -- для SSD
effective_io_concurrency = 200            -- для SSD
default_statistics_target = 200

-- Autovacuum (для scan_logs high-write)
autovacuum_max_workers = 4
autovacuum_naptime = '10s'
autovacuum_vacuum_cost_limit = 2000
```

**Partitioning scan_logs** (для write throughput):

```sql
-- Партиционирование по месяцам
CREATE TABLE scan_logs (
  id         UUID DEFAULT gen_random_uuid(),
  event_id   UUID NOT NULL,
  ticket_id  UUID,
  scanned_at TIMESTAMPTZ DEFAULT NOW(),
  -- ... остальные поля
) PARTITION BY RANGE (scanned_at);

CREATE TABLE scan_logs_2026_06 PARTITION OF scan_logs
  FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
  
CREATE TABLE scan_logs_2026_07 PARTITION OF scan_logs
  FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');

-- Auto-create partitions через pg_partman
```

---

## Benchmark: как проверить

```bash
# Установить k6 (load testing tool)
brew install k6

# k6 скрипт: verify-load-test.js
```

```javascript
// verify-load-test.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 100 },    // ramp up
    { duration: '2m',  target: 500 },    // sustain
    { duration: '1m',  target: 1000 },   // peak
    { duration: '30s', target: 0 },      // ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<100'],     // 95th percentile < 100ms
    http_req_failed: ['rate<0.01'],       // < 1% errors
  },
};

const PAYLOADS = JSON.parse(open('./test-payloads.json')); // pre-generated

export default function () {
  const payload = PAYLOADS[Math.floor(Math.random() * PAYLOADS.length)];

  const res = http.post(
    'http://localhost:3001/api/v1/verify',
    JSON.stringify({ payload: payload.qr, gateId: 'load-test-gate' }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  check(res, {
    'status is 200': (r) => r.status === 200,
    'has result': (r) => JSON.parse(r.body).result !== undefined,
  });
}
```

```bash
# Запуск
k6 run verify-load-test.js

# Ожидаемый результат (3 ноды + все оптимизации):
#   ✓ http_req_duration ... p(95)=42ms
#   ✓ http_reqs ........... 12,847/s
#   ✓ http_req_failed ..... 0.02%
```

---

## Summary: какой level нужен для какого масштаба

| Масштаб | Пример | RPS target | Levels | Инфра |
|---------|--------|-----------|--------|-------|
| Маленький | Воркшоп (50 чел) | <100 | Baseline | 1 нода, Neon free |
| Средний | Конференция (500) | 500-1k | L1 | 1 нода, managed PG |
| Большой | Концерт (5k) | 1k-5k | L1+L2 | 1 нода, PgBouncer |
| **Стадион** | **Футбол (30k)** | **5k-10k** | **L1+L2+L3** | **2-3 ноды, replica** |
| Фестиваль | Multi-day (100k) | 10k-50k | L1-L4 | 3-5 нод, Redis cluster |
| Платформа | SaaS (500k) | 50k+ | L1-L5 | K8s, auto-scale |

> **Для 10k RPS:** достаточно Levels 1-3 (async scan logs + optimistic locking + PgBouncer + read replica). Это **2-3 NestJS ноды** + PgBouncer + 1 read replica + Redis.

---

## Инфраструктура для 10k RPS

```bash
# Минимальная конфигурация сервера:
# - Backend: 2× (2 vCPU, 4 GB RAM) — NestJS nodes
# - PostgreSQL: 1× (4 vCPU, 8 GB RAM) — Primary
# - PG Replica: 1× (2 vCPU, 4 GB RAM) — Read-only
# - Redis:     1× (1 vCPU, 2 GB RAM) — Nonce + ticket cache
# - PgBouncer: co-located с backend
# - Load Balancer: Nginx/HAProxy

# Примерная стоимость (облако):
# Hetzner:  ~€80/мес
# AWS:      ~$200/мес
# DigitalOcean: ~$120/мес
```

---

## Gate Throughput Planning — 50k пользователей/час

> Для стадионных мероприятий (50,000+ участников) ключевой bottleneck — не backend RPS, а **физическая пропускная способность гейтов** и rate limit.

### Расчёт

```
50,000 entries / 60 min = 833 entries/min (среднее)

Пиковый сценарий (80% приходят за первые 30 мин):
  40,000 / 30 min = 1,333 entries/min = 22 entries/sec
```

### Gate Capacity Table

| Участников | Время входа | Пиковый RPS | Гейтов (рекомендуемо) | Rate Limit (120/gate/min) | Backend Level |
|-----------|------------|-------------|----------------------|--------------------------|---------------|
| 500 | 30 мин | ~1/sec | 2 | 240/min ✅ | Baseline |
| 5,000 | 30 мин | ~5/sec | 5 | 600/min ✅ | L1 |
| 20,000 | 30 мин | ~15/sec | 10 | 1,200/min ✅ | L1+L2 |
| **50,000** | **30 мин** | **~30/sec** | **15-20** | **1,800-2,400/min ✅** | **L1+L2+L3** |
| 100,000 | 60 мин | ~40/sec | 30+ | 3,600/min ✅ | L1-L4 |

### Рекомендации для 50k+

1. **Rate limit:** увеличить до `200 req/gate/min` для стадионов (конфигурируется per event)
2. **Физические гейты:** 1 gate = ~2-3 scan/sec (human throughput). Для 50k за 30 мин = 15-20 гейтов
3. **Backend headroom:** 30 verify/sec = 1,800/min. Даже baseline NestJS (3k RPS) справляется с 50k
4. **Network:** каждый gate scanner = ~1 KB/req. 30 req/sec = ~30 KB/sec — WiFi/4G достаточно

> **Вывод:** для 50k участников/час **backend не является bottleneck.** Ограничивающий фактор — количество физических гейтов и скорость сканирования.

---

## Purchase RPS — производительность покупки

> При flash sale (открытие продажи билетов на популярный ивент) нагрузка на purchase endpoint может быть высокой.

### Bottleneck Analysis

```
POST /events/:id/purchase:
  DB: check availability       ~1ms   (read)
  DB: reserve slot (atomic)    ~2ms   (write, atomic UPDATE)
  DB: create order             ~1ms   (write)
  Payment gateway API:         ~200-500ms  (external, async)
  ─────────────────────────────────
  Sync path:                   ~4ms   (без payment gateway)
  Total with gateway:          ~200-500ms
```

**Ключевой insight:** payment gateway — внешний bottleneck (~200-500ms). Решение: **async payment initiation**.

### Queue-based Minting (P0 для 10k purchase RPS)

При flash sale NFT mint не может быть синхронным (Solana: ~4k TPS реальных, mint = 1 TX).

```typescript
// Решение: BullMQ queue для отложенного minting
@Injectable()
export class MintQueueService {
  constructor(
    @InjectQueue('mint') private mintQueue: Queue,
  ) {}

  async queueMint(order: Order): Promise<void> {
    await this.mintQueue.add('mint-ticket', {
      orderId: order.id,
      eventId: order.eventId,
      ticketTypeId: order.ticketTypeId,
      recipientWallet: order.buyerWallet,
      buyerEmail: order.buyerEmail,
    }, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: true,
    });
  }
}

// Worker (отдельный процесс)
@Processor('mint')
export class MintProcessor {
  @Process('mint-ticket')
  async handleMint(job: Job): Promise<void> {
    const { orderId, recipientWallet, buyerEmail } = job.data;
    
    // 1. Mint NFT on Solana
    const { mintAddress, txSignature } = await this.mintService.mint(job.data);
    
    // 2. Update order status
    await this.prisma.order.update({
      where: { id: orderId },
      data: { mintStatus: 'minted', ticketId: mintAddress, status: 'completed' },
    });
    
    // 3. Send notification
    await this.notificationService.sendTicketReady(buyerEmail, mintAddress);
  }
}
```

### Purchase Capacity Table

| Сценарий | RPS | Stragegy | Инфра |
|----------|-----|----------|-------|
| Воркшоп (50 билетов) | <1 | Sync mint | Baseline |
| Конференция (500) | ~10 | Sync mint | 1 нода |
| Концерт flash sale (5k) | ~100 | Queue mint | 1 нода + BullMQ |
| **Стадион (30k)** | **~500** | **Queue mint** | **2 ноды + BullMQ** |
| Фестиваль (100k) | ~1,000 | Queue mint + sharding | 3+ ноды + BullMQ |

### Webhook Idempotency

Kaspi/Stripe/CloudPayments могут отправить webhook повторно. Защита:

```typescript
// Idempotency: processed_webhooks table или Redis SET NX
async processWebhook(webhookId: string, handler: () => Promise<void>): Promise<void> {
  const key = `webhook:${webhookId}`;
  const isNew = await this.redis.set(key, '1', 'NX', 'EX', 86400); // 24h TTL
  
  if (!isNew) {
    this.logger.warn(`Duplicate webhook ${webhookId}, skipping`);
    return;
  }
  
  await handler();
}
```
