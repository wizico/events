# 14. Solana RPC — стратегия, провайдеры, деплой

> Как и куда подключаться к Solana. Провайдеры, rate limits, failover, self-hosted вариант.

---

## RPC Usage в проекте

Наш backend обращается к Solana RPC в нескольких точках:

| Операция | Метод RPC | Частота | Критичность |
|----------|----------|---------|-------------|
| Mint NFT | `sendTransaction` | При каждой покупке | 🔴 Critical |
| Verify ownership | `getTokenAccountsByOwner` | При каждом verify (опционально) | 🟡 High |
| Confirm TX | `getTransaction` / `confirmTransaction` | После mint и SOL payment | 🔴 Critical |
| SOL payment verify | `getTransaction` | При каждой SOL оплате | 🔴 Critical |
| NFT transfer (resale) | `sendTransaction` | При каждой перепродаже | 🔴 Critical |
| Balance check | `getBalance` | При SOL payment UI | 🟢 Low |
| Account info | `getAccountInfo` | Редко (admin debugging) | 🟢 Low |

### Пиковая нагрузка на RPC

```
Сценарий: Flash sale 5,000 билетов за 30 мин
  - sendTransaction (mint):     5,000 calls
  - confirmTransaction:         5,000 calls (polling, ~2-3 calls each = 15,000)
  - getTransaction (SOL pay):   ~1,000 calls (если 20% платят SOL)
  ─────────────────────────────────────
  Total:                        ~21,000 RPC calls / 30 мин = ~12 req/sec
  
Сценарий: Стадион 50,000 entry/hour (verify optional)
  - getTokenAccountsByOwner:    0 (off-chain verify, не обращаемся к RPC)
  - Total:                      0 RPC calls (verify полностью off-chain)
```

> **Ключевой insight:** верификация билетов на входе **не требует RPC** — всё off-chain через БД. RPC нужен только для mint и payment.

---

## Стратегия: 3 уровня

### Level 1: Public RPC (devnet / MVP)

```bash
SOLANA_RPC_URL=https://api.devnet.solana.com
```

| Параметр | Значение |
|----------|---------|
| **Стоимость** | Бесплатно |
| **Rate limit** | ~100 req/10 sec (нестабильно) |
| **Latency** | 100-500ms (варьируется) |
| **SLA** | Нет |
| **Подходит для** | Разработка, devnet тестирование, демо |

> ⚠️ **Не для продакшена.** Public RPC нестабилен, может дропать запросы, нет гарантий.

### Level 2: Dedicated RPC Provider (mainnet / продакшен)

Рекомендуемый подход для production. Провайдер берёт на себя ноды, SLA, масштабирование.

| Провайдер | Free Tier | Paid Plan | Latency | Особенности |
|-----------|----------|-----------|---------|-------------|
| **[Helius](https://helius.dev)** | 500k req/мес | $49/мес (2M req) → $199/мес (50M) | ~50ms | 🏆 DAS API, webhooks, NFT API, лучший для NFT проектов |
| **[QuickNode](https://quicknode.com)** | 500 req/сек | $49/мес (Discovery) → custom | ~30ms | Marketplace add-ons, Solana-first |
| **[Triton](https://triton.one)** | — | Custom pricing | ~20ms | Самый быстрый, используют top Solana проекты |
| **[Alchemy](https://alchemy.com)** | 300M CU/мес | $49/мес (Growth) → custom | ~60ms | Multi-chain, хороший dashboard |
| **[Ankr](https://ankr.com)** | 30 req/сек | $49/мес (Premium) | ~80ms | Multi-chain, дешевле |
| **[Shyft](https://shyft.to)** | 100 req/сек | Custom | ~50ms | NFT API, callback webhooks |

#### Рекомендация для проекта:

**1. Devnet:** Public RPC (бесплатно, достаточно)

**2. Mainnet MVP:** Helius Free Tier (500k req/мес) — покрывает ~8,000 мints/мес

**3. Mainnet Scale:** Helius Growth ($199/мес, 50M req) — покрывает ~500,000 mints/мес

```bash
# Production .env
SOLANA_RPC_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_API_KEY
SOLANA_NETWORK=mainnet-beta

# Fallback RPC (optional)
SOLANA_RPC_FALLBACK_URL=https://solana-mainnet.g.alchemy.com/v2/YOUR_API_KEY
```

### Level 3: Self-Hosted RPC (enterprise / полный контроль)

Для случаев когда нужен полный контроль, zero-dependency, или >100M req/мес.

---

## Self-Hosted Solana RPC Node

### Когда нужен self-hosted?

| Критерий | Dedicated Provider | Self-Hosted |
|----------|-------------------|-------------|
| Стоимость при >100M req/мес | $500+/мес | ~$300/мес (сервер) |
| Latency | 20-80ms | <10ms (same DC) |
| Data sovereignty | Данные у провайдера | Полный контроль |
| SLA control | Зависит от провайдера | Вы управляете |
| Ops overhead | Нулевой | Высокий (updates, monitoring) |
| Время запуска | 5 минут | 2-3 дня (первый sync) |

> **Рекомендация:** self-hosted оправдан при >$500/мес на RPC или требованиях к latency <10ms. Для большинства проектов — dedicated provider.

### Требования к серверу

```bash
# Минимальные требования для Solana RPC node (mainnet):
# CPU:    16 cores (32 рекомендуется)
# RAM:    512 GB (минимум 256 GB)
# Disk:   2 TB NVMe SSD (ledger хранение)
# Network: 1 Gbps (минимум 300 Mbps)
# OS:     Ubuntu 22.04 LTS

# Примерная стоимость:
# Bare Metal (Hetzner AX162):  ~€300/мес
# AWS i3.8xlarge:               ~$2,500/мес
# Latitude.sh:                  ~$400/мес
```

### Установка Solana RPC ноды

```bash
# 1. Установить Solana CLI
sh -c "$(curl -sSfL https://release.solana.com/v1.18.22/install)"
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"

# 2. Создать identity keypair (не валидатор, только RPC)
solana-keygen new --outfile ~/validator-keypair.json --no-bip39-passphrase

# 3. Создать директории
mkdir -p /mnt/solana-ledger
mkdir -p /mnt/solana-accounts

# 4. Запустить RPC node (не валидатор!)
solana-validator \
  --identity ~/validator-keypair.json \
  --known-validator 7Np41oeYqPefeNQEHSv1UDhYrehxin3NStELsSKCT4K2 \
  --known-validator GdnSyH3YtwcxFvQrVVJMm1JhTS4QVX7MFsX56uJLUfiZ \
  --known-validator DE1bawNcRJB9rVm3buyMVfr8mBEoyyu73NBovf2oXJsJ \
  --known-validator CakcnaRDHka2gXyfbEd2d3xsvkJkqsLw2akB3zsN1D2S \
  --entrypoint entrypoint.mainnet-beta.solana.com:8001 \
  --entrypoint entrypoint2.mainnet-beta.solana.com:8001 \
  --entrypoint entrypoint3.mainnet-beta.solana.com:8001 \
  --expected-genesis-hash 5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d \
  --rpc-port 8899 \
  --rpc-bind-address 0.0.0.0 \
  --full-rpc-api \
  --no-voting \
  --ledger /mnt/solana-ledger \
  --accounts /mnt/solana-accounts \
  --account-index program-id \
  --account-index spl-token-owner \
  --limit-ledger-size 200000000 \
  --log /var/log/solana/validator.log
```

### Systemd Service

```ini
# /etc/systemd/system/solana-rpc.service
[Unit]
Description=Solana RPC Node
After=network.target

[Service]
Type=simple
User=solana
ExecStart=/home/solana/.local/share/solana/install/active_release/bin/solana-validator \
  --identity /home/solana/validator-keypair.json \
  --known-validator 7Np41oeYqPefeNQEHSv1UDhYrehxin3NStELsSKCT4K2 \
  --entrypoint entrypoint.mainnet-beta.solana.com:8001 \
  --rpc-port 8899 \
  --rpc-bind-address 127.0.0.1 \
  --full-rpc-api \
  --no-voting \
  --ledger /mnt/solana-ledger \
  --accounts /mnt/solana-accounts \
  --limit-ledger-size 200000000 \
  --log /var/log/solana/validator.log
Restart=always
RestartSec=10
LimitNOFILE=1000000

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable solana-rpc
sudo systemctl start solana-rpc
```

### Nginx Reverse Proxy (рекомендуется)

```nginx
# /etc/nginx/sites-available/solana-rpc
upstream solana_rpc {
    server 127.0.0.1:8899;
}

server {
    listen 443 ssl http2;
    server_name rpc.yourdomain.com;

    ssl_certificate     /etc/letsencrypt/live/rpc.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/rpc.yourdomain.com/privkey.pem;

    # Rate limiting
    limit_req_zone $binary_remote_addr zone=rpc:10m rate=100r/s;

    location / {
        limit_req zone=rpc burst=200 nodelay;
        
        proxy_pass http://solana_rpc;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        
        # CORS (если frontend обращается напрямую)
        add_header Access-Control-Allow-Origin "*";
        add_header Access-Control-Allow-Methods "POST, OPTIONS";
        add_header Access-Control-Allow-Headers "Content-Type";
        
        # Timeout для long-polling confirmations
        proxy_read_timeout 60s;
    }
}
```

### Мониторинг

```bash
# Health check endpoint
curl http://localhost:8899 -X POST -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}'
# → {"jsonrpc":"2.0","result":"ok","id":1}

# Slot lag (сколько отстаём от сети)
curl http://localhost:8899 -X POST -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"getSlot"}'

# Сравнить с публичным:
curl https://api.mainnet-beta.solana.com -X POST -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"getSlot"}'
```

```typescript
// Health check в NestJS
@Injectable()
export class SolanaHealthService {
  constructor(private connection: Connection) {}

  async checkHealth(): Promise<{ healthy: boolean; slotLag: number }> {
    try {
      const [localSlot, referenceSlot] = await Promise.all([
        this.connection.getSlot(),
        new Connection('https://api.mainnet-beta.solana.com').getSlot(),
      ]);
      
      const slotLag = referenceSlot - localSlot;
      const healthy = slotLag < 150; // ~1 мин отставания допустимо
      
      return { healthy, slotLag };
    } catch (error) {
      return { healthy: false, slotLag: -1 };
    }
  }
}
```

---

## Failover & Retry Strategy

### Multi-RPC Configuration

```typescript
// solana-connection.service.ts
import { Connection, ConnectionConfig } from '@solana/web3.js';

interface RpcEndpoint {
  url: string;
  weight: number;          // 1-10, higher = preferred
  maxRetries: number;
  timeoutMs: number;
}

@Injectable()
export class SolanaConnectionService {
  private endpoints: RpcEndpoint[];
  private connections: Map<string, Connection> = new Map();

  constructor(private configService: ConfigService) {
    this.endpoints = [
      {
        url: this.configService.get('SOLANA_RPC_URL'),       // primary
        weight: 10,
        maxRetries: 3,
        timeoutMs: 30_000,
      },
      {
        url: this.configService.get('SOLANA_RPC_FALLBACK_URL'),  // fallback
        weight: 5,
        maxRetries: 2,
        timeoutMs: 30_000,
      },
      {
        url: 'https://api.mainnet-beta.solana.com',          // last resort
        weight: 1,
        maxRetries: 1,
        timeoutMs: 60_000,
      },
    ].filter(e => e.url);  // remove unconfigured

    for (const ep of this.endpoints) {
      this.connections.set(ep.url, new Connection(ep.url, {
        commitment: 'confirmed',
        confirmTransactionInitialTimeout: ep.timeoutMs,
      }));
    }
  }

  /**
   * Execute RPC call with automatic failover.
   * Tries endpoints in weight order, falls back on error.
   */
  async execute<T>(
    fn: (connection: Connection) => Promise<T>,
    operation: string = 'rpc-call',
  ): Promise<T> {
    const sorted = [...this.endpoints].sort((a, b) => b.weight - a.weight);
    let lastError: Error | null = null;

    for (const endpoint of sorted) {
      const connection = this.connections.get(endpoint.url)!;
      
      for (let attempt = 1; attempt <= endpoint.maxRetries; attempt++) {
        try {
          return await fn(connection);
        } catch (error) {
          lastError = error as Error;
          
          // Rate limit → сразу fallback к следующему провайдеру
          if (this.isRateLimitError(error)) {
            this.logger.warn(
              `RPC rate limit on ${endpoint.url}, switching to next provider`,
            );
            break; // next endpoint
          }
          
          // Network error → retry
          if (attempt < endpoint.maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, attempt), 10_000);
            this.logger.warn(
              `RPC ${operation} failed (attempt ${attempt}/${endpoint.maxRetries}), ` +
              `retrying in ${delay}ms: ${(error as Error).message}`,
            );
            await this.sleep(delay);
          }
        }
      }
    }

    throw new Error(
      `All RPC endpoints exhausted for ${operation}: ${lastError?.message}`,
    );
  }

  /** Get primary connection (for direct use) */
  getConnection(): Connection {
    return this.connections.get(this.endpoints[0].url)!;
  }

  private isRateLimitError(error: unknown): boolean {
    const msg = (error as Error).message?.toLowerCase() ?? '';
    return msg.includes('429') || msg.includes('rate limit') || msg.includes('too many');
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
```

### Использование в сервисах

```typescript
// mint.service.ts
@Injectable()
export class MintService {
  constructor(private solana: SolanaConnectionService) {}

  async mintNft(params: MintParams): Promise<MintResult> {
    return this.solana.execute(async (connection) => {
      // Весь код минта использует connection из failover
      const { blockhash } = await connection.getLatestBlockhash();
      
      const tx = new Transaction();
      // ... build transaction ...
      
      const signature = await connection.sendTransaction(tx, [payer, mint]);
      await connection.confirmTransaction(signature, 'confirmed');
      
      return { mintAddress: mint.publicKey.toBase58(), txSignature: signature };
    }, 'mint-nft');
  }
}
```

---

## Environment Variables

```bash
# === Required ===
SOLANA_NETWORK=devnet                                   # devnet | mainnet-beta
SOLANA_RPC_URL=https://api.devnet.solana.com           # primary RPC endpoint

# === Production (recommended) ===
SOLANA_RPC_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_KEY
SOLANA_RPC_FALLBACK_URL=https://solana-mainnet.g.alchemy.com/v2/YOUR_KEY

# === Self-hosted ===
SOLANA_RPC_URL=https://rpc.yourdomain.com
SOLANA_RPC_FALLBACK_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_KEY

# === Advanced ===
SOLANA_COMMITMENT=confirmed                            # processed | confirmed | finalized
SOLANA_TX_TIMEOUT_MS=30000                             # transaction confirmation timeout
SOLANA_MAX_RETRIES=3                                   # max retries per endpoint
```

---

## Devnet vs Mainnet — переключение

```typescript
// config/solana.config.ts
export const SOLANA_CONFIG = {
  devnet: {
    rpcUrl: 'https://api.devnet.solana.com',
    network: 'devnet' as const,
    explorerUrl: 'https://explorer.solana.com/?cluster=devnet',
    airdropAvailable: true,
    confirmationTimeout: 30_000,
  },
  'mainnet-beta': {
    rpcUrl: process.env.SOLANA_RPC_URL!,
    network: 'mainnet-beta' as const,
    explorerUrl: 'https://explorer.solana.com',
    airdropAvailable: false,
    confirmationTimeout: 60_000,
  },
};

// Переключение: ОДНА переменная окружения
const config = SOLANA_CONFIG[process.env.SOLANA_NETWORK as keyof typeof SOLANA_CONFIG];
```

---

## Стоимость RPC для проекта

### Расчёт по сценариям

| Сценарий | Mints/мес | RPC calls/мес | Рекомендация | Стоимость |
|----------|----------|---------------|-------------|-----------|
| **MVP / devnet** | 0-100 | <5,000 | Public RPC | **$0** |
| **Пилот (1 ивент)** | 50-200 | ~10,000 | Helius Free | **$0** |
| **Запуск (5 ивентов/мес)** | 1,000 | ~50,000 | Helius Free | **$0** |
| **Рост (50 ивентов/мес)** | 10,000 | 500,000 | Helius Free или Starter | **$0-49** |
| **Масштаб (500 ивентов)** | 50,000 | 2,500,000 | Helius Growth | **$199** |
| **Enterprise (5,000 ивентов)** | 500,000 | 25,000,000 | Helius Business или Self-hosted | **$499+** |

> **Вывод:** до 10,000 мints/мес — **бесплатно** с Helius Free Tier (500k req/мес). Для 90% кейсов достаточно.

### RPC — не bottleneck

```
Verify (entry):     0 RPC calls   (полностью off-chain)
QR generation:      0 RPC calls   (off-chain signing)
Scan logs:          0 RPC calls   (PostgreSQL only)
Dashboard WS:       0 RPC calls   (PostgreSQL + WebSocket)
─────────────────────────────────────────
Mint:               ~5 RPC calls per mint
Payment (SOL):      ~3 RPC calls per payment
Transfer (resale):  ~5 RPC calls per transfer
```

**RPC нужен ТОЛЬКО для on-chain операций (mint/transfer/pay). Все операционные пути (verify, scan, QR, dashboard) работают без обращения к Solana.**

---

## Checklist перед mainnet

- [ ] Зарегистрироваться у RPC провайдера (Helius рекомендуется)
- [ ] Получить API key, установить в `SOLANA_RPC_URL`
- [ ] Настроить fallback URL (`SOLANA_RPC_FALLBACK_URL`)
- [ ] Изменить `SOLANA_NETWORK=mainnet-beta`
- [ ] Обновить `TREASURY_WALLET_ADDRESS` на mainnet wallet
- [ ] Пополнить treasury wallet SOL для rent и fees
- [ ] Протестировать mint + verify + payment flow на mainnet
- [ ] Настроить мониторинг RPC health (Grafana / UptimeRobot)
- [ ] Настроить алерты при failover на fallback RPC
