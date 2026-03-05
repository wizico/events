# 11. Performance Architecture — 10k+ RPS

> Цель: обеспечить стабильные **≥10,000 requests/sec** на двух критических flow:
> 1. **Публичный покупательский flow:** каталог → страница ивента → seat lock → purchase → payment → mint
> 2. **Gate verification:** `POST /verify` при входе на мероприятие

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

## Purchase Flow — High-Load Architecture (10k+ RPS)

> Flash sale: открытие продаж на популярный ивент. 50k+ пользователей одновременно.
> Каждый этап flow должен выдерживать 10k+ RPS.

### Полный user journey + bottleneck analysis

```
Этап 1: Каталог (афиша)
────────────────────────────
  GET /events/public                   ← 10k+ RPS   Самый загруженный
  Latency target: p99 < 50ms
  Стратегия: CDN + ISR (10s TTL) + covering index
  DB load: 0 (CDN hit 99%+)

Этап 2: Страница ивента (ГОРЯЧАЯ!)
────────────────────────────
  GET /events/public/:slug             ← 10k+ RPS   Все на одной странице при flash sale
  Latency target: p99 < 50ms
  Стратегия: CDN edge cache (5s TTL) + Redis L2 (5s) + read replica L3
  DB load: ~0 (CDN hit 95%+, Redis hit 4%+, DB < 1%)
  ВАЖНО: при flash sale 50k пользователей одновременно на одном slug!

Этап 2.5: Seatmap availability (ГОРЯЧАЯ!)
────────────────────────────
  GET /venues/:id/seats/availability   ← 10k+ RPS initial load, затем WebSocket
  WS /venues/:id/seats/live            ← 50k concurrent connections
  Latency target: p99 < 50ms
  Стратегия: Redis HGETALL (pre-warmed hash) + WebSocket дельта-обновления
  DB load: 0 (Redis = hot source, pre-warmed при активации ивента)
  ВАЖНО: initial GET 10k+, далее WebSocket снижает до дельт (~100 events/sec broadcast)

Этап 3: Seat lock (ГОРЯЧАЯ!)
────────────────────────────
  POST /venues/:id/seats/lock          ← 10k+ RPS (взрыв в первые 10 сек)
  Latency target: p99 < 50ms
  Стратегия: Redis SET NX EX (O(1), ~1ms) + async DB write
  DB load: 0 в hot path (async fire-and-forget)

Этап 4: Purchase (create order)
────────────────────────────
  POST /events/:id/purchase            ← 2-5k RPS (после seat lock отсеивает 50%+)
  Latency target: p99 < 200ms
  Стратегия: idempotency key + atomic slot reservation + async payment init
  DB load: 1 write TX (minted_count + order)

Этап 5: Payment callback
────────────────────────────
  POST /webhooks/kaspi|stripe|cp       ← 1-2k RPS (задержка от gateway)
  Latency target: p99 < 500ms (external dependency)
  Стратегия: idempotency + BullMQ для processing + webhook verification
  DB load: 1 write TX (payment + order status)

Этап 6: Mint (async)
────────────────────────────
  BullMQ mint-queue                    ← 500 RPS max (Solana TPS limit)
  Latency target: best-effort (~2-5s)
  Стратегия: queue + 3 workers + exponential backoff
```

### NestJS Backend — архитектурные решения для 10k RPS

#### 1. Service Isolation (разделение hot/cold paths)

```typescript
// Разделение NestJS instances по зонам нагрузки:

// Instance Group A: "catalog" (3+ instances, максимум read)
// - GET /events/public/*
// - GET /venues/*/layout
// - Только read replica DB
// - Redis cache layer
// - Не имеет write-операций

// Instance Group B: "purchase" (2+ instances, write-heavy)
// - POST /venues/*/seats/lock
// - POST /events/*/purchase
// - Пишет в primary DB
// - Redis SET NX для seat locks

// Instance Group C: "workers" (2+ instances, background)
// - BullMQ processors (mint, email, notifications)
// - Webhook handlers
// - Cron jobs (expire orders, unlock seats)
```

#### 2. Catalog Caching Layer (NestJS CacheInterceptor)

```typescript
// events.controller.ts
@Controller('events')
export class EventsController {
  
  @Get('public')
  @Header('Cache-Control', 's-maxage=10, stale-while-revalidate=30')
  async getCatalog(
    @Query() query: CatalogQueryDto,
  ): Promise<PaginatedResponse<EventSummary>> {
    // 1. Redis cache check (TTL 10s)
    const cacheKey = `catalog:${hashQuery(query)}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return JSON.parse(cached);
    
    // 2. Read replica query (covering index)
    const result = await this.prisma.$queryRaw`
      SELECT slug, title, venue, image_url, start_at,
             MIN(price_fiat) as min_price,
             SUM(max_supply - minted_count) as available
      FROM events e
      JOIN ticket_types tt ON tt.event_id = e.id
      WHERE e.status = 'active' AND e.start_at > NOW()
      ${query.category ? Prisma.sql`AND e.category = ${query.category}` : Prisma.empty}
      ${query.city ? Prisma.sql`AND e.city = ${query.city}` : Prisma.empty}
      GROUP BY e.id
      ORDER BY e.start_at
      LIMIT ${query.limit} OFFSET ${query.offset}
    `;
    
    // 3. Cache result
    await this.redis.set(cacheKey, JSON.stringify(result), 'EX', 10);
    return result;
  }

  @Get('public/:slug')
  @Header('Cache-Control', 's-maxage=5, stale-while-revalidate=30')
  async getBySlug(@Param('slug') slug: string) {
    const cacheKey = `event:${slug}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

    const event = await this.prisma.event.findUnique({
      where: { slug },
      include: {
        ticketTypes: {
          select: { id: true, name: true, priceFiat: true, currency: true,
                    maxSupply: true, mintedCount: true, maxEntries: true },
        },
        venue: { select: { id: true, name: true, totalSeats: true } },
      },
    });
    
    if (event) await this.redis.set(cacheKey, JSON.stringify(event), 'EX', 5);
    return event;
  }
}
```

#### 3. Seat Lock — Redis-first, DB-async

```typescript
// venues.service.ts — оптимизированный для 10k+ RPS
@Injectable()
export class VenuesService {
  
  async lockSeat(eventId: string, seatId: string, sessionId: string): Promise<LockResult> {
    // Step 1: Redis SET NX (~1ms, O(1)) — это единственный hot-path
    const key = `seat:${eventId}:${seatId}`;
    const locked = await this.redis.set(key, sessionId, 'NX', 'EX', 600);
    
    if (!locked) {
      return { locked: false, reason: 'seat_taken' };
    }
    
    // Step 2: DB write — async, не блокирует ответ
    // Fire-and-forget: DB = durability, Redis = speed
    setImmediate(() => {
      this.prisma.eventSeat.update({
        where: { eventId_venueSeatId: { eventId, venueSeatId: seatId } },
        data: { status: 'locked', lockedBy: sessionId,
                lockedUntil: new Date(Date.now() + 600_000) },
      }).catch(err => this.logger.error('DB seat lock failed', err));
    });
    
    // Step 3: WebSocket broadcast
    this.seatsGateway.emitSeatLocked(eventId, seatId);
    
    return {
      locked: true,
      seatId,
      lockedUntil: new Date(Date.now() + 600_000).toISOString(),
    };
  }
}
```

> **Почему Redis-first:** при 10k concurrent seat lock requests DB становится bottleneck (каждый `UPDATE` = row lock). Redis `SET NX` — O(1), ~100k ops/sec, нет lock contention. DB используется только как durability layer.

#### 4. Purchase — Idempotent Atomic Reservation

```typescript
// orders.service.ts
@Injectable()
export class OrdersService {
  
  async createOrder(dto: CreateOrderDto): Promise<Order> {
    // 1. Idempotency check (Redis, ~0.3ms)
    if (dto.idempotencyKey) {
      const existing = await this.redis.get(`idem:${dto.idempotencyKey}`);
      if (existing) return JSON.parse(existing);
    }

    // 2. Validate seat lock (Redis, ~0.3ms)
    if (dto.seatId) {
      const lockOwner = await this.redis.get(`seat:${dto.eventId}:${dto.seatId}`);
      if (lockOwner !== dto.sessionId) {
        throw new ConflictException('Место не заблокировано за вами');
      }
    }

    // 3. Atomic slot reservation (DB, ~2ms)
    const order = await this.prisma.$transaction(async (tx) => {
      // Atomic: UPDATE ... SET minted_count = minted_count + 1
      // WHERE minted_count < max_supply
      const [reserved] = await tx.$queryRaw<any[]>`
        UPDATE ticket_types
        SET minted_count = minted_count + ${dto.quantity}
        WHERE id = ${dto.ticketTypeId}::uuid
          AND minted_count + ${dto.quantity} <= COALESCE(max_supply, 2147483647)
        RETURNING id, minted_count
      `;
      if (!reserved) throw new ConflictException('Sold out');

      return tx.order.create({
        data: {
          eventId: dto.eventId,
          ticketTypeId: dto.ticketTypeId,
          quantity: dto.quantity,
          seatId: dto.seatId,
          status: 'pending',
          paymentMethod: dto.paymentMethod,
          buyerEmail: dto.buyerEmail,
          idempotencyKey: dto.idempotencyKey,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 min TTL
        },
      });
    });

    // 4. Cache idempotency result (Redis, async)
    if (dto.idempotencyKey) {
      await this.redis.set(`idem:${dto.idempotencyKey}`, JSON.stringify(order), 'EX', 900);
    }

    // 5. Init payment (async, не блокирует response)
    const paymentData = await this.paymentGateway.initiate(order, dto.paymentMethod);

    return { ...order, payment: paymentData };
  }
}
```

#### 5. Connection Pooling и Request Pipeline

```
NestJS Instance (per-service group)
│
├── Fastify adapter (2-5x быстрее Express для JSON serialization)
│   Platform: @nestjs/platform-fastify
│
├── Redis connection pool (ioredis)
│   Cluster mode: 3 nodes, pipeline batching
│   Commands/sec: ~100k per node
│
├── PgBouncer (per-instance sidecar)
│   Mode: transaction
│   Pool size: 10 per NestJS instance
│   Total: 3 instances × 10 = 30 active connections
│
└── BullMQ (shared Redis)
    Queues: mint-queue, email-queue, notification-queue
    Workers: 3 × separate processes
```

```typescript
// main.ts — переключение на Fastify
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: false }),
  );
  
  app.enableCors();
  app.setGlobalPrefix('api/v1');
  
  // Cluster mode: использовать все CPU cores
  await app.listen(process.env.PORT || 9000, '0.0.0.0');
}
```

### Seat Availability — Redis Hash + WebSocket

```typescript
// При открытии продаж: pre-warm Redis hash из DB
@Injectable()
export class SeatCacheService {
  
  async warmEventSeats(eventId: string): Promise<void> {
    const seats = await this.prisma.eventSeat.findMany({
      where: { eventId },
      select: { venueSeatId: true, status: true },
    });
    
    const pipeline = this.redis.pipeline();
    const key = `seats:${eventId}`;
    
    for (const seat of seats) {
      pipeline.hset(key, seat.venueSeatId, seat.status);
    }
    pipeline.expire(key, 3600); // 1 hour TTL
    await pipeline.exec();
    
    this.logger.log(`Pre-warmed ${seats.length} seats for event ${eventId}`);
  }
  
  // O(1) проверка availability
  async getSeatStatus(eventId: string, seatId: string): Promise<string> {
    return await this.redis.hget(`seats:${eventId}`, seatId) ?? 'available';
  }
  
  // Bulk availability (для seatmap render)
  async getAllSeats(eventId: string): Promise<Record<string, string>> {
    return await this.redis.hgetall(`seats:${eventId}`);
  }
}
```

### Rate Limiting — пер-endpoint стратегия

| Endpoint | Rate Limit | Window | Обоснование |
|----------|-----------|--------|------|
| `GET /events/public` | 100 req/IP/min | 60s | CDN покрывает 99%, защита от scraping |
| `GET /events/public/:slug` | 60 req/IP/min | 60s | Stale-while-revalidate |
| `POST /venues/*/seats/lock` | 10 req/IP/sec | 1s | Защита от mass-lock bots |
| `POST /events/*/purchase` | 5 req/IP/min | 60s | Нормальный покупатель = 1-2 req |
| `POST /webhooks/*` | 1000 req/source-IP/min | 60s | Payment gateway callbacks |
| `POST /verify` | 120 req/gateId/min | 60s | По 1 скану в 0.5 сек |

### Purchase Capacity Table

| Сценарий | RPS (весь flow) | Concurrent | Strategy | Инфра |
|----------|----------------|------------|----------|------|
| Воркшоп (50) | <10 | <50 | Sync, без cache | 1 нода |
| Конференция (500) | ~100 | ~500 | Redis cache | 1 нода + Redis |
| Концерт (5k) | ~1k | ~5k | CDN + Redis + queue | 2 ноды + BullMQ |
| **Стадион (30k)** | **5-10k** | **50k** | **CDN + Redis-first + Fastify** | **3+ ноды, read replica** |
| Фестиваль (100k) | 10-50k | 200k | Service isolation + auto-scale | K8s, 5+ нод |

### Queue-based Minting (P0 для 10k purchase RPS)

При flash sale NFT mint не может быть синхронным (Solana: ~4k TPS реальных, mint = 1 TX).

```typescript
// Решение: BullMQ queue для отложенного minting
@Injectable()
export class MintQueueService {
  constructor(@InjectQueue('mint') private mintQueue: Queue) {}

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

### Webhook Idempotency

Kaspi/Stripe/CloudPayments могут отправить webhook повторно. Защита:

```typescript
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

### Load Testing — k6 сценарии для purchase flow

```bash
# Сценарий 1: Flash sale (старт продаж)
k6 run --vus 10000 --duration 5m \
  --env TARGET=https://api.example.com \
  scenarios/flash-sale.js

# Сценарий 2: Конкурентный seat lock (стресс Redis)
k6 run --vus 10000 --duration 2m \
  scenarios/concurrent-seat-lock.js

# Цели (все горячие этапы = 10k+ RPS):
# GET  /events/public              → p99 < 50ms   (CDN hit)
# GET  /events/public/:slug        → p99 < 50ms   (CDN/Redis hit)  ← 10k+ RPS!
# GET  /venues/:id/seats/avail     → p99 < 50ms   (Redis HGETALL)  ← 10k+ RPS!
# POST /venues/:id/seats/lock      → p99 < 50ms   (Redis NX)       ← 10k+ RPS!
# POST /events/:id/purchase        → p99 < 200ms  (DB write)
# GET  /orders/:id                 → p99 < 50ms   (Redis cache)
# WS seat updates                  → latency < 200ms
```

