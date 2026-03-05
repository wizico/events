# 7. Deployment Recipes

## Обзор инфраструктуры

```
┌─────────────────────────────────────────────────┐
│                  PRODUCTION                      │
│                                                  │
│  ┌─────────────┐  ┌───────────┐  ┌───────────┐ │
│  │  Vercel     │  │ Render    │  │ Neon /     │ │
│  │  (Frontend) │  │ or Fly.io │  │ Supabase   │ │
│  │             │  │ (Backend) │  │ (Postgres) │ │
│  │ • Dashboard │  │ • API     │  │ • Data     │ │
│  │ • Wallet    │  │ • Workers │  │ • Logs     │ │
│  └─────────────┘  └───────────┘  └───────────┘ │
│                                                  │
│  ┌─────────────┐  ┌───────────┐                 │
│  │ Arweave /   │  │ Helius /  │                 │
│  │ IPFS        │  │ QuickNode │                 │
│  │ (Metadata)  │  │ (RPC)     │                 │
│  └─────────────┘  └───────────┘                 │
└─────────────────────────────────────────────────┘
```

---

## 1. Database: PostgreSQL

### Вариант A: Neon (рекомендуется для старта)

Serverless Postgres, бесплатный tier.

```bash
# 1. Создать проект на https://neon.tech
# 2. Получить connection string
DATABASE_URL="postgresql://user:pass@ep-xxx.eu-central-1.aws.neon.tech/ticketing?sslmode=require"
```

### Вариант B: Supabase

```bash
# 1. Создать проект на https://supabase.com
# 2. Settings → Database → Connection string
DATABASE_URL="postgresql://postgres:pass@db.xxx.supabase.co:5432/postgres"
```

### Вариант C: Self-hosted (Docker)

```yaml
# docker-compose.yml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ticketing
      POSTGRES_USER: ticketing_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
```

### Миграции

```bash
cd backend
npx prisma migrate deploy       # применить миграции
npx prisma db seed              # заполнить начальные данные (опционально)
```

---

## 2. Backend: Verifier API (NestJS)

### Вариант A: Render

```bash
# 1. Подключить GitHub репозиторий на https://render.com
# 2. Создать Web Service:
#    - Build Command: cd backend && npm install && npm run build
#    - Start Command: cd backend && npm run start:prod
#    - Environment: Node 18+

# 3. Environment Variables:
DATABASE_URL=postgresql://...
JWT_SECRET=your-super-secret-key-here
SOLANA_NETWORK=devnet
SOLANA_RPC_URL=https://api.devnet.solana.com
GATE_AUTHORITY_PRIVATE_KEY=base58_encoded_keypair
PORT=3001
```

### Вариант B: Fly.io

```bash
# 1. Установить flyctl
brew install flyctl

# 2. Инициализировать
cd backend
fly launch --name ticketing-api

# 3. Задать секреты
fly secrets set DATABASE_URL="postgresql://..."
fly secrets set JWT_SECRET="your-super-secret-key-here"
fly secrets set SOLANA_NETWORK="devnet"
fly secrets set SOLANA_RPC_URL="https://api.devnet.solana.com"
fly secrets set GATE_AUTHORITY_PRIVATE_KEY="base58_encoded_keypair"

# 4. Деплой
fly deploy
```

**fly.toml:**

```toml
app = "ticketing-api"
primary_region = "ams"

[build]
  dockerfile = "Dockerfile"

[http_service]
  internal_port = 3001
  force_https = true
  auto_stop_machines = true
  auto_start_machines = true
  min_machines_running = 1

[env]
  PORT = "3001"
  NODE_ENV = "production"
```

### Вариант C: Docker (self-hosted)

```yaml
# docker-compose.yml → добавить к postgres:
services:
  api:
    build:
      context: ./backend
      dockerfile: Dockerfile
    environment:
      DATABASE_URL: postgresql://ticketing_user:${DB_PASSWORD}@postgres:5432/ticketing
      JWT_SECRET: ${JWT_SECRET}
      SOLANA_NETWORK: devnet
      SOLANA_RPC_URL: https://api.devnet.solana.com
      GATE_AUTHORITY_PRIVATE_KEY: ${GATE_AUTHORITY_KEY}
      PORT: 3001
    ports:
      - "3001:3001"
    depends_on:
      - postgres
```

**backend/Dockerfile:**

```dockerfile
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:18-alpine
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
EXPOSE 3001
CMD ["node", "dist/main"]
```

---

## 3. Frontend: Organizer Dashboard + Attendee Wallet

### Vercel (рекомендуется)

```bash
# 1. Подключить GitHub на https://vercel.com
# 2. Настроить проекты:

# Organizer Dashboard
Root Directory: admin
Build Command: npm run build
Output Directory: .next
Framework: Next.js

# Attendee Wallet
Root Directory: frontend  # Публичный сайт + ЛК (заменяет attendee-wallet)
Build Command: npm run build

# 3. Environment Variables (в Vercel UI):
NEXT_PUBLIC_API_URL=https://ticketing-api.onrender.com/api/v1
NEXT_PUBLIC_SOLANA_NETWORK=devnet
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
```

### Netlify (альтернатива)

```bash
# netlify.toml
[build]
  base = "admin"
  command = "npm run build"
  publish = ".next"

[build.environment]
  NEXT_PUBLIC_API_URL = "https://ticketing-api.fly.dev/api/v1"
  NEXT_PUBLIC_SOLANA_NETWORK = "devnet"
```

---

## 4. Mobile: Gate Scanner (Expo)

### Development

```bash
cd mobile
npx expo start
# Сканируйте QR в Expo Go на телефоне
```

### Production Build

```bash
# iOS (требуется Apple Developer Account)
npx eas build --platform ios --profile production

# Android
npx eas build --platform android --profile production

# или: APK для прямой установки (без Play Store)
npx eas build --platform android --profile preview
```

### EAS Config

```json
// eas.json
{
  "build": {
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "distribution": "store"
    }
  }
}
```

---

## 5. Metadata Storage

### Arweave (рекомендуется для NFT)

```bash
# Установить Bundlr CLI
npm install -g @bundlr-network/client

# Загрузить metadata
bundlr upload metadata.json \
  --host https://node1.bundlr.network \
  --wallet wallet.json \
  --currency solana
```

### IPFS (альтернатива)

```bash
# через Pinata
curl -X POST https://api.pinata.cloud/pinning/pinJSONToIPFS \
  -H "Authorization: Bearer $PINATA_JWT" \
  -H "Content-Type: application/json" \
  -d @metadata.json
```

---

## 6. Solana RPC

### Devnet (бесплатно)

```
SOLANA_RPC_URL=https://api.devnet.solana.com
```

### Mainnet (production)

| Провайдер | Бесплатный tier | Рекомендация |
|-----------|-----------------|-------------|
| [Helius](https://helius.dev) | 100K req/day | ⭐ Лучший для NFT (DAS API) |
| [QuickNode](https://quicknode.com) | 25 req/sec | Хороший general purpose |
| [Alchemy](https://alchemy.com) | 300M CU/month | Альтернатива |

> Подробная документация по RPC: провайдеры, failover, self-hosted, cost analysis — в [14-solana-rpc.md](./14-solana-rpc.md).

## Environment Variables — полный список

```bash
# === Database ===
DATABASE_URL=postgresql://user:pass@host:5432/ticketing

# === Auth ===
JWT_SECRET=your-256-bit-secret
JWT_EXPIRES_IN=24h

# === Solana ===
SOLANA_NETWORK=devnet                    # devnet | mainnet-beta
SOLANA_RPC_URL=https://api.devnet.solana.com

# === Gate Authority ===
GATE_AUTHORITY_PRIVATE_KEY=base58_encoded_keypair  # НЕ кладите в Git!

# === Custodial Wallets ===
MASTER_ENCRYPTION_KEY=64_hex_chars_256bit_key  # AES-256-GCM мастер-ключ

# === API ===
PORT=3001
CORS_ORIGINS=https://dashboard.example.com,https://wallet.example.com

# === Rate Limiting ===
RATE_LIMIT_VERIFY=120       # req/min для /verify
RATE_LIMIT_DEFAULT=60       # req/min для остальных

# === Redis (опционально, для nonce cache) ===
REDIS_URL=redis://localhost:6379

# === Frontend (Next.js) ===
NEXT_PUBLIC_API_URL=http://localhost:9000/api/v1
NEXT_PUBLIC_SOLANA_NETWORK=devnet
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
```

---

## Checklist перед продакшеном

- [ ] `SOLANA_NETWORK` переключён на `mainnet-beta`
- [ ] RPC URL указывает на dedicated провайдер (Helius/QuickNode)
- [ ] `JWT_SECRET` — сильный, случайный, минимум 256 бит
- [ ] `GATE_AUTHORITY_PRIVATE_KEY` хранится в secrets manager, НЕ в коде
- [ ] `MASTER_ENCRYPTION_KEY` хранится в secrets manager (KMS/Vault для production)
- [ ] HTTPS настроен на всех endpoints
- [ ] CORS ограничен конкретными доменами
- [ ] Бекапы PostgreSQL настроены (ежедневно)
- [ ] Rate limiting включён
- [ ] Cron job `autoCompleteExpiredEvents` работает (каждые 15 мин)
- [ ] Redis доступен для nonce cache (или fallback на in-memory)
- [ ] Monitoring/alerting настроен (UptimeRobot, Sentry)
- [ ] DNS и SSL сертификаты настроены
