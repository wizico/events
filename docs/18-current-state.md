# Current Project State

> Снимок текущего состояния проекта. Обновляй после каждой крупной сессии.
> Последнее обновление: **2026-03-05** (после S.1-11, MVP Done).

---

## Реализованные модули

### Backend (`backend/src/modules/`)

| Модуль | Статус | Файлы | Описание |
|--------|--------|-------|----------|
| **auth** | Done | controller, service, dto | JWT auth: email-login, register, nonce (legacy) |
| **users** | Done | controller, service, dto | CRUD пользователей, @Roles guard |
| **events** | Done | controller, service, dto, spec | CRUD ивентов + ticket types |
| **tickets** | Done | controller, service, dto, spec, custodial-wallet | Mint NFT + QR generation |
| **verify** | Done | controller, service, dto, spec, buffer, offline | Atomic verify + scan log buffer |
| **scan-logs** | Done | controller, service, dto, spec, gateway | WS live dashboard + REST |
| **wallet** | Done | controller, service | ЛК: getTicket, generateQr |
| **mail** | Done | service | Email отправка (ticket after mint) |
| **solana** | Done | connection service | Multi-RPC failover |
| **payments** | Scaffold | controller, service (empty) | Модуль создан, логика = TODO |
| **marketplace** | Scaffold | controller, service (empty) | Модуль создан, логика = TODO |

### Admin Dashboard (`admin/`)

| Страница | Статус | Роут |
|----------|--------|------|
| Event List | Done | `/` |
| Event Detail | Done | `/events/[id]` |
| Mint Form | Done | `/events/[id]/mint` |
| Live Dashboard | Done | `/events/[id]/live` |
| Login | Done | `/` (AuthGate — email/password) |

Auth: email/password (JWT в localStorage). Wallet auth **удалён**.

### Mobile Scanner (`mobile/`)

| Экран | Статус | Файл |
|-------|--------|------|
| Login | Done | `LoginScreen.tsx` (email/password) |
| Event Select | Done | `EventSelectScreen.tsx` |
| Scanner | Done | `ScannerScreen.tsx` (camera + QR) |

Services: `api.ts`, `verifyApi.ts`, `qrDecoder.ts`, `offlineService.ts` (stub).

### Frontend Public (`frontend/`)

**Пустая директория.** Инициализация в Wave C1 (`/init-frontend`).

---

## Database (Prisma Schema)

12 моделей в `backend/prisma/schema.prisma`:

| Модель | Таблица | Статус |
|--------|---------|--------|
| Organizer | organizers | Done |
| User | users | Done (email auth, roles) |
| Event | events | Done |
| TicketType | ticket_types | Done |
| Ticket | tickets | Done |
| ScanLog | scan_logs | Done |
| CustodialWallet | custodial_wallets | Done |
| Order | orders | Done (scaffold) |
| Payment | payments | Done (scaffold) |
| Listing | listings | Done (scaffold) |
| ResalePolicy | resale_policies | Done (scaffold) |

**Ещё не добавлены** (Wave A-B):
- Venue, VenueSeat, EventSeat (A3)
- slug, category, city, isFeatured в events (A2)
- imageUrl, thumbnailUrl, ogImageUrl в events (A1)
- seatId, idempotencyKey в orders (A4)
- serviceFee, paymentFee, totalAmount в orders (B3)
- Settlement (D4)

---

## ENV переменные (`backend/.env`)

```
DATABASE_URL          — PostgreSQL connection string
PORT                  — Backend port (9000)
JWT_SECRET            — JWT signing secret
JWT_EXPIRES_IN        — Token expiry (24h)
SOLANA_RPC_URL        — Solana RPC endpoint
SOLANA_NETWORK        — devnet / mainnet-beta
SOLANA_PAYER_PRIVATE_KEY — Mint authority keypair
SOLANA_COMMITMENT     — confirmed
SOLANA_MAX_RETRIES    — RPC retry count
SOLANA_TX_TIMEOUT_MS  — TX timeout
GATE_AUTHORITY_PRIVATE_KEY — Ed25519 QR signing key
MASTER_ENCRYPTION_KEY — AES-256-GCM for custodial wallets
REDIS_HOST            — Redis host (localhost)
REDIS_PORT            — Redis port (6379)
SMTP_HOST / PORT / USER / PASSWORD — Mailgun SMTP
SMTP_FROM / FROM_NAME — Sender
SMTP_ENABLED          — true/false
FRONTEND_URL          — For email links
```

**Ещё не добавлены** (Wave A-B):
- `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`, `S3_PUBLIC_URL` (A1)
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY` (B2)
- `KASPI_MERCHANT_ID`, `KASPI_API_KEY`, `KASPI_WEBHOOK_SECRET` (B2)
- `CP_PUBLIC_ID`, `CP_API_SECRET` (B2)
- `SOL_TREASURY_ADDRESS` (B2)
- `SERVICE_FEE_RATE` (B3)
- `MINT_QUEUE_CONCURRENCY` (B4)

---

## Тестовые данные (seed)

`backend/prisma/seed.ts` создаёт:
- admin user: `admin@ticketing.local` / `admin123` (role: admin)
- organizer user: `org@ticketing.local` / `org123` (role: organizer)
- Organizer запись привязана к org user

---

## Запуск

```bash
# Backend
cd backend && pnpm start:dev          # http://localhost:9000

# Admin
cd admin && pnpm dev                  # http://localhost:3000

# Mobile
cd mobile && npx expo start           # Expo Go

# Frontend (после C1)
cd frontend && pnpm dev               # http://localhost:3001
```

---

## Следующий шаг

**Wave A1 — Image Upload (S3/MinIO)**
См. `docs/15-ai-playbook.md` §Wave A.
