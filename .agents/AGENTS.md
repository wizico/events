# Solana Ticketing Kit — Agent Rules

> Эти правила определяют контекст, стандарты и ограничения для AI-агента при разработке проекта.

## Проект

**Solana Ticketing Kit** — open-source инфраструктурный набор для NFT-билетов на Solana.
Полная документация: `/docs/` (14 файлов, ~5,600 строк).

## Структура монорепо

```
crypto-ticketing/
├── backend/          # NestJS — Verifier API, Auth, Mint, Payments
├── admin/            # Next.js — Organizer Dashboard
├── mobile/           # Expo React Native — Gate Scanner
├── packages/
│   └── ticketing-kit/ # Core library: mint, verify, QR helpers
├── apps/
│   └── attendee-wallet/ # React PWA — "мой билет"
└── docs/             # 14 документов — полная спецификация
```

## Технологический стек

| Layer | Technology | Version |
|-------|-----------|---------|
| **Backend** | NestJS | 10+ |
| **ORM** | Prisma | 5+ |
| **Database** | PostgreSQL | 16 |
| **Cache/Queue** | Redis + BullMQ | 7+ |
| **Dashboard** | Next.js (App Router) | 14+ |
| **Scanner** | Expo (React Native) | SDK 50+ |
| **Wallet PWA** | React + Vite | 18+ |
| **Blockchain** | Solana (@solana/web3.js) | 1.9+ |
| **NFT** | Metaplex (@metaplex-foundation/js) | latest |
| **Crypto** | tweetnacl, @noble/ed25519, bs58 | latest |
| **Styling** | Vanilla CSS (CSS Modules + CSS Variables) | — |
| **Language** | TypeScript (strict mode) | 5.3+ |
| **Package Manager** | pnpm | 8+ |
| **Testing** | Jest (backend), Vitest (frontend) | — |

## Обязательная документация

Перед началом работы над ЛЮБОЙ фичей — ПРОЧИТАЙ соответствующие docs:

| Задача | Обязательно прочитать |
|--------|----------------------|
| Любая backend работа | `02-architecture.md`, `03-data-model.md`, `04-api-reference.md` |
| Верификация / QR | `05-qr-and-anti-fraud.md` |
| UI / компоненты | `13-design-system.md` |
| Платежи | `12-payments-and-marketplace.md` |
| Performance | `11-performance.md` |
| Solana / RPC | `14-solana-rpc.md` |
| Deployment | `07-deployment.md` |
| User flows | `06-user-flows.md` |

## Правила кодирования

### TypeScript

- **Strict mode** обязателен (`"strict": true` в tsconfig)
- Используй **interfaces** для DTO, **types** для union/intersection
- Не используй `any` — используй `unknown` и type guards
- Все public API-функции должны иметь JSDoc комментарии
- Error handling: используй custom exception classes (NestJS `HttpException`)

```typescript
// ✅ Правильно
interface CreateOrderDto {
  ticketTypeId: string;
  paymentMethod: 'sol' | 'kaspi' | 'stripe' | 'cloudpayments';
  buyerEmail: string;
}

// ❌ Неправильно
function createOrder(data: any) { ... }
```

### NestJS Backend

- Один модуль per feature: `EventsModule`, `TicketsModule`, `PaymentsModule`, `VerifyModule`
- Используй `class-validator` + `class-transformer` для DTO validation
- **Все DB-операции** через Prisma (`this.prisma.xxx`)
- **Транзакции** через `this.prisma.$transaction([...])`
- **Cron jobs** через `@nestjs/schedule`
- **Queues** через `@nestjs/bullmq`
- Config через `@nestjs/config` + `ConfigService`
- Логирование через `Logger` (NestJS built-in)

```typescript
// Структура модуля:
// src/
//   modules/
//     events/
//       events.module.ts
//       events.controller.ts
//       events.service.ts
//       dto/
//         create-event.dto.ts
//       entities/
//         event.entity.ts
```

### Prisma / Database

- Schema файл: `backend/prisma/schema.prisma`
- **Источник истины для таблиц**: `docs/03-data-model.md` (10 таблиц)
- Всегда создавай migration: `npx prisma migrate dev --name описание`
- UUID для всех primary keys
- `TIMESTAMPTZ` для всех дат
- Enum'ы через string (`VARCHAR`) — не Prisma `enum` (для гибкости)

### Frontend (Next.js / React)

- **CSS**: Vanilla CSS с CSS Modules + CSS Variables из `docs/13-design-system.md`
- **НЕ используй** TailwindCSS
- **Стилизация**: `Component.module.css` рядом с компонентом
- **Design tokens**: импорт через CSS Variables (`var(--color-primary)`)
- **Шрифт**: Inter (Google Fonts)
- **Тема**: Dark mode по умолчанию, light mode как альтернатива

### Expo (React Native)

- Theme object из `docs/13-design-system.md` (секция "React Native Theme")
- `StyleSheet.create()` для стилей
- Camera: `expo-camera`
- Haptics: `expo-haptics`
- Secure Storage: `expo-secure-store`

### Solana

- RPC connection через `SolanaConnectionService` (failover, doc 14)
- **Devnet** для разработки, mainnet через env var
- NFT minting через Metaplex JS SDK
- Все TX: `confirmed` commitment (не `finalized` — слишком долго)
- **Queue-based minting** для production (BullMQ, doc 11)

## Правила верификации

### Performance критерии

- `POST /verify` latency: **< 50ms** (p99)
- `POST /events/:id/purchase` latency: **< 200ms** (без gateway)
- Atomic verify: **zero race conditions** (SELECT FOR UPDATE или optimistic locking)
- Scan result UI: **< 500ms** (QR scan → зелёный/красный экран)

### Security

- **Ed25519** подпись QR payload (gate_authority keypair)
- **AES-256-GCM** для custodial wallet encryption
- **JWT** для API auth (access token)
- **Rate limiting** на все endpoints (doc 04)
- **Webhook signature verification** для payment gateways
- **Никогда** не логировать private keys, encryption keys, JWT secrets
- ENV vars через `.env` (git-ignored), **никогда** не хардкодить secrets

### Тестирование

- Backend unit tests: **каждый service** должен иметь `.spec.ts`
- E2E тесты: main flows (mint → verify → mark used)
- Load testing: k6 scripts для `/verify` endpoint (doc 11)
- Frontend: component tests для critical UI (scan result, QR display)

## Работа с Git

- **Conventional commits**: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`
- **Branch naming**: `feat/payment-integration`, `fix/verify-race-condition`
- **PR description**: ссылка на doc (e.g., "Implements doc 12 §2.3")
- Не коммитить `.env`, `node_modules`, `dist/`

## Порядок разработки

Следуй roadmap из `docs/10-roadmap.md`:

### Фаза 1 (Неделя 1-2): Core Backend + Dashboard
1. `backend/` — Prisma schema, modules, verify pipeline
2. `admin/` — event CRUD, ticket minting UI

### Фаза 2 (Неделя 3-4): Scanner + Wallet
3. `mobile/` — Gate Scanner (Expo)
4. `apps/attendee-wallet/` — PWA

### Фаза 3 (Неделя 5-6): Polish + Pilot
5. Integration tests, deployment
6. Documentation, pilot event

### Фаза 5 (Post-grant): Payments + Marketplace
7. Payment gateways (doc 12)
8. Marketplace (doc 12)

## Запрещено

- ❌ TailwindCSS (используй Vanilla CSS)
- ❌ `any` в TypeScript
- ❌ Хардкод секретов
- ❌ Two-step verify (всегда atomic: verify + mark-used в 1 TX)
- ❌ Sync NFT minting в production (используй queue)
- ❌ Public Solana RPC в production (используй Helius/QuickNode)
- ❌ Prisma enum types (используй string для гибкости миграций)
- ❌ Modifications to docs/ без обновления cross-references
