# Solana Ticketing Kit — Agent Rules

> Эти правила определяют контекст, стандарты и ограничения для AI-агента при разработке проекта.

## Проект

**Solana Ticketing Kit** — open-source инфраструктурный набор для NFT-билетов на Solana.
Полная документация: `/docs/` (18 файлов).

## Структура монорепо

```
crypto-ticketing/
├── backend/          # NestJS — Verifier API, Auth, Mint, Payments
├── admin/            # Next.js — Organizer Dashboard
├── frontend/         # Next.js — Public site (афиша, покупка, /my/*)
├── mobile/           # Expo React Native — Gate Scanner
└── docs/             # 18 документов — полная спецификация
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
| **Frontend Public** | Next.js (App Router) | 14+ |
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
| Frontend Primary Market | `17-frontend-primary-market.md` |
| Scanner Auth | `16-scanner-auth.md` |
| AI Playbook (порядок разработки) | `15-ai-playbook.md` |
| Текущее состояние проекта | `18-current-state.md` |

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

Следуй очереди из `docs/15-ai-playbook.md` — промты распределены по волнам:

### MVP (Done): Backend + Dashboard + Scanner
- S.1-11 — core backend, admin dashboard, gate scanner, auth

### Wave A: Backend Data Layer
- A1 Image Upload → A2 Public API → A3 Venues → A4 Orders+Seatmap

### Wave B: Payments
- B1 Orchestrator → B2 Gateways → B3 Service Fee → B4 Queue Minting

### Wave C: Frontend Public
- C1 Init → C2 Catalog → C3 Purchase → C4 My → C5 Seatmap → C6 Polish

### Wave D: Platform Features
- D1 Onboarding → D2 Refunds → D3 Emails → D4 Settlement → D5 Analytics

### Wave E: Infrastructure + Quality
- E1 i18n → E2 Search → E3 Monitoring → E4 E2E → E5 Deploy → E6 Offline → E7 Marketplace → E8 GitHub

**Правило:** один промт = одна сессия. Не объединять. Не пропускать зависимости.

## Запрещено

- ❌ TailwindCSS (используй Vanilla CSS)
- ❌ `any` в TypeScript
- ❌ Хардкод секретов
- ❌ Two-step verify (всегда atomic: verify + mark-used в 1 TX)
- ❌ Sync NFT minting в production (используй queue)
- ❌ Public Solana RPC в production (используй Helius/QuickNode)
- ❌ Prisma enum types (используй string для гибкости миграций)
- ❌ Emoji в UI веб-проектов (admin, frontend) — профессиональный стиль "Zero Emoji". Иконки только через SVG/CSS. В мобильном сканере допускается ✅/❌ только в ScanResultOverlay.
- ❌ Modifications to docs/ без обновления cross-references
