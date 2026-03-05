# 10. Roadmap

## Фаза 0: Подготовка (до старта гранта)

- [x] Описание проекта и позиционирования (public good)
- [x] Архитектурная документация
- [x] Модель данных (on-chain + off-chain)
- [x] API specification (atomic verify, WebSocket, QR refresh)
- [x] QR format & anti-fraud spec (Ed25519, nonce, expiration)
- [x] User flows для всех ролей (включая custodial wallet)
- [x] Deployment recipes
- [x] Grant proposal draft
- [ ] Подача заявки в Superteam KZ

---

## Фаза 1: MVP — Core Kit + Demo (Недели 1–2)

### Backend (Verifier API)

- [x] Инициализация NestJS проекта
- [x] PostgreSQL schema (Prisma migrations)
- [x] Auth модуль (email/password + wallet legacy, JWT, RBAC)
- [x] Events CRUD + activate/complete/cancel endpoints
- [x] Ticket Types CRUD (с атомарным minted_count инкрементом)
- [x] Ticket minting (Metaplex NFT, self-custody + custodial wallet)
- [x] Atomic verify endpoint (verify + mark-used в одной DB-транзакции)
- [x] `GET /tickets/:id/qr` -- генерация подписанного QR (Ed25519)
- [x] Health check endpoint
- [x] Базовый rate limiting (по gate_id и IP)
- [x] Nonce cache (Redis)
- [x] Custodial wallet: AES-256-GCM encryption, `custodial_wallets` table
- [ ] Cron: auto-complete expired events (каждые 15 мин, batch expire tickets)

### Core Library (ticketing-kit)

- [ ] Mint helpers (NFT)
- [ ] Verify helpers (ownership check, metadata parse)
- [ ] QR payload builder (short keys: eid, tid, wal, non, sig)
- [ ] QR payload signer (Ed25519, tweetnacl)
- [ ] QR payload verifier
- [ ] TypeScript types & interfaces (TicketQRPayload, etc.)

### Organizer Dashboard (Next.js)

- [x] Email/password auth (RBAC: admin, organizer, scanner)
- [x] Create event page
- [x] Event detail page
- [x] Add ticket type
- [x] Mint ticket form (поддержка: wallet address ИЛИ email/phone)
- [x] Tickets list with status
- [x] Event cancellation (с подтверждением)
- [x] Базовый responsive UI
- [x] WebSocket live scan dashboard

### Demo

- [ ] 1 тестовый ивент на devnet
- [ ] 10 минтированных билетов (mix: self-custody + custodial)
- [ ] Верификация каждого через `POST /verify`
- [ ] Screen recording демо

---

## Фаза 2: Gate Scanner + Hardened Security (Недели 3–4)

### Gate Scanner (Expo React Native)

- [x] Инициализация Expo проекта
- [x] Camera -> QR scanning
- [x] Полноэкранный результат (зеленый / красный / желтый offline)
- [x] Sound/haptic feedback
- [x] Выбор мероприятия и gate_id
- [x] Scan history (локально)
- [ ] Offline mode: кеш билетов при старте + delta sync
- [ ] Configurable offline policy per-event (pessimistic/optimistic/block)
- [ ] Offline conflict resolution при reconnect
- [ ] `POST /scan-logs/offline` endpoint для offline log flush
- [ ] Auto-reconnect при восстановлении сети

### Anti-Fraud

- [x] Signed QR payload (Ed25519, tweetnacl, bs58)
- [x] Nonce validation (Redis, TTL 5 мин)
- [x] QR expiration (5 мин TTL, auto-refresh в ЛК)
- [x] Rate limiting: 120/min per gate_id, 10/min per IP
- [x] Replay detection (used nonce -> reject)

### Audit & Analytics

- [x] Scan logs с полным контекстом (append-only)
- [ ] Фильтрация по: времени, результату, gate_id, типу билета
- [ ] CSV export
- [x] WebSocket live updates (WS /events/:id/live)
- [x] Dashboard: live-счётчики входов (через WebSocket)

---

## Фаза 3: Pilot + Docs + Deploy (Недели 5–6)

### Пилотное мероприятие

- [ ] Найти локальный ивент/воркшоп/кружок в KZ
- [ ] Согласовать с организатором
- [ ] Создать ивент + минтить 20+ билетов (custodial + self-custody)
- [ ] Развернуть gate scanner на телефоне охранника
- [ ] Провести полный цикл: mint -> QR -> scan -> valid
- [ ] Собрать feedback (организатор + участники + охрана)
- [ ] Фото/видео пилота

### Личный кабинет (frontend/ /my/*)

- [ ] Auth по ссылке/токену -- для покупателей
- [ ] Список моих билетов
- [ ] Детали билета
- [ ] QR-код (через `GET /tickets/:id/qr`, автообновление каждые 4 мин)
- [ ] Таймер обратного отсчёта

### Documentation

- [ ] README.md в корне репо
- [ ] Финализация всех docs/*
- [ ] Video walkthrough (5 мин)
- [ ] Blog post на dev.to

### Deploy Templates

- [ ] Vercel config для dashboard
- [ ] Render/Fly config для API
- [ ] Docker Compose (полный стек)
- [ ] GitHub Actions CI/CD
- [ ] .env.example для каждого сервиса

---

## Фаза 4: Post-Grant Enhancements (v1.5)

### On-chain Mark Used (Вариант B)

- [ ] Solana program: `markUsed` instruction (Anchor framework)
- [ ] Тесты программы
- [ ] Dual mode: off-chain (default) + on-chain (opt-in per event)

### cNFT Support (Compressed NFTs)

- [ ] Bubblegum integration
- [ ] Merkle tree management
- [ ] Bulk minting (1000+ билетов за $0.01)
- [ ] DAS API для ownership verification

### Per-event Gate Authority Keys

- [ ] Генерация Ed25519 keypair при создании ивента
- [ ] Encrypted storage (AES-256-GCM, мастер-ключ из KMS/Vault)
- [ ] Ротация ключей без инвалидации существующих QR

### Seatmap

- [ ] Визуальный выбор мест (SVG-based)
- [ ] Интеграция с ticket type + seat
- [ ] Seat reservation при минте

---

## Фаза 5: Коммерческий продукт (v2.0)

### Self-service покупка + фиатные оплаты (спроектировано → [doc 12](./12-payments-and-marketplace.md))

- [ ] Публичная страница ивента: "Купить билет"
- [ ] Payment Orchestrator (Kaspi QR, Stripe, CloudPayments, SOL)
- [ ] Queue-based minting (BullMQ → worker → mint NFT)
- [ ] Reservation + TTL 15 мин (protect from overselling)
- [ ] Webhook processing + idempotency
- [ ] Автоматический refund при отмене ивента
- [ ] Чек/квитанция

### Marketplace (спроектировано → [doc 12](./12-payments-and-marketplace.md))

- [ ] Вторичный рынок билетов (off-chain listings + on-chain NFT transfer)
- [ ] Royalty для организатора при перепродаже (configurable %)
- [ ] Price ceiling + price floor (защита от спекуляций и демпинга)
- [ ] Resale policies per event (организатор настраивает)
- [ ] Fund distribution: seller / organizer / platform split

### SaaS Dashboard

- [ ] Multi-tenant организаторы
- [ ] Analytics: воронка продаж, heatmap времени входа, конверсия
- [ ] CRM: email-рассылки, push-уведомления
- [ ] Брендированный gate app (white-label)
- [ ] Тарифы и биллинг

### Расширения

- [ ] Мерч привязка (NFT → доп. товары)
- [ ] Dynamic pricing (повышение цены по мере продажи)
- [ ] Multi-day passes (фестивали)
- [ ] Группировка билетов (семейный пакет)
- [ ] Loyalty program (повторные посетители)

---

## Ключевые технические решения

| Решение | Выбор | Альтернатива | Когда пересмотреть |
|---------|-------|-------------|-------------------|
| NFT vs cNFT | NFT (MVP) | cNFT | Фаза 4 (массовые ивенты) |
| Used: off-chain vs on-chain | Off-chain (atomic) | On-chain program | Фаза 4 (trustless) |
| Verify: atomic vs two-step | **Atomic** (одна TX) | ~~Два запроса~~ | Никогда, two-step = race condition |
| Gate Scanner: Expo vs PWA | Expo | PWA | Если нужен web-only |
| Wallet: self-custody vs custodial | **Оба** | Только self-custody | — |
| QR format: full keys vs short | **Short** (eid, tid...) | Full (eventId, ticketId...) | — |
| DB: managed vs self-hosted | Neon (managed) | Docker Postgres | Если нужен контроль |
| RPC: public vs dedicated | Public devnet | Helius/QuickNode | Mainnet launch |
| Live updates: WS vs polling | **WebSocket** + polling fallback | Только polling | — |
| Gate authority: single vs per-event | Single (MVP) | Per-event | Фаза 4 |

---

## Метрики по фазам

| Фаза | Метрика | Цель |
|------|---------|------|
| 1 | Работающий API + Dashboard | Done |
| 1 | Atomic verify latency | < 100ms |
| 2 | Scan latency (QR -> зеленый/красный экран) | < 500ms |
| 3 | Пилот: билетов использовано | >= 20 |
| 3 | GitHub stars | >= 50 |
| 4 | cNFT cost per 1000 tickets | < $0.05 |
| 5 | Monthly active events | >= 10 |

---

## Revenue-Focused Sprint Plan (от CTO + CPO)

> Переструктурированный план с фокусом на revenue generation.
> Принцип: каждые 2 недели -- deployable increment.

| Неделя | Backend + Infra | Product + Frontend |
|--------|----------------|--------------------|
| 1-2 | Payments: Kaspi QR + Stripe | Frontend: каталог + страница ивента |
| 3-4 | Payments: webhook + idempotency | Frontend: checkout + ЛК |
| 5-6 | Venues: seat lock + Redis | Frontend: seatmap viewer |
| 7-8 | Load testing (k6, 10k RPS) | Frontend: polish + mobile |
| 9-10 | Mainnet migration + RPC failover | Onboarding flow организатора |
| 11-12 | Marketplace backend | Marketplace frontend + analytics |

### Блокеры для launch:

- [ ] `payments.service.ts` -- реализовать (Kaspi QR + Stripe)
- [ ] `frontend/` -- каталог, страница ивента, checkout, ЛК
- [ ] CI/CD pipeline (GitHub Actions)
- [ ] APM: Sentry + Prometheus
- [ ] Монетизация: service fee в order price calculation
- [ ] Settlement flow: выплаты организаторам
