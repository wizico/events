# 🤖 AI Development Playbook — Solana Ticketing Kit

> Пошаговая инструкция: как заставить AI-агента разработать полноценный продукт.
> Каждый промпт — copy-paste. Каждая сессия — один результат.

---

## Как это работает

1. Вы копируете промпт → вставляете в чат с AI
2. AI читает ваши docs/ и .agents/AGENTS.md автоматически
3. AI пишет код, запускает, проверяет, фиксит ошибки
4. Вы проверяете результат → переходите к следующему промпту

**Правило:** одна сессия = один промпт. Не объединяйте.

---

## Подготовка (один раз)

### 1. Убедитесь, что `.agents/AGENTS.md` в корне проекта

AI читает этот файл автоматически. Он содержит все правила, стек, стандарты.

### 2. Убедитесь, что `docs/` содержит все 14 файлов

AI будет ссылаться на них при написании кода.

### 3. Установите инструменты

```bash
# Node.js 20+
node --version

# pnpm
npm install -g pnpm

# Solana CLI (для devnet)
sh -c "$(curl -sSfL https://release.solana.com/v1.18.22/install)"
```

---

## Фаза 1: Backend Core (Сессии 1-6)

### Сессия 1 — Инициализация Backend ✅ `отработана`

```
/init-backend
```

**Что получите:** NestJS проект, Prisma schema (10 таблиц), SolanaConnectionService, .env, первая миграция.

**Проверка:** `cd backend && pnpm build` должен пройти без ошибок.

---

### Сессия 2 — Auth Module ✅ `отработана` → `обновлена в С.10.5`

```
Создай модуль auth в backend.

Требования:
- JWT аутентификация (access token, 24h expiry)
- POST /auth/login — вход по wallet signature (Phantom sign message)
- POST /auth/nonce — получить nonce для подписи
- JwtAuthGuard для защиты endpoints
- CurrentUser decorator

Реализуй по:
- docs/04-api-reference.md §Authentication
- docs/02-architecture.md §Auth

После реализации запусти билд и убедись что всё компилируется.
```

---

### Сессия 3 — Events Module ✅ `отработана`

```
Создай модуль events в backend.

Реализуй все CRUD endpoints из docs/04-api-reference.md §Events & Ticket Types:
- POST /events — создать ивент
- GET /events — список ивентов организатора
- GET /events/:id — детали ивента
- PATCH /events/:id — обновить
- POST /events/:id/activate — активировать
- POST /events/:id/complete — завершить
- CRUD для ticket_types

Защити все endpoints через JwtAuthGuard.
Организатор видит только свои ивенты.

Напиши unit тесты для EventsService.
После реализации запусти билд и тесты.
```

---

### Сессия 4 — Tickets Module (Mint + QR) ✅ `отработана`

```
Создай модуль tickets в backend.

Реализуй:
1. POST /tickets/mint — минт NFT билета
   - Создание Metaplex NFT с metadata из docs/03-data-model.md §NFT Metadata
   - Если получатель без кошелька → создать custodial wallet (AES-256-GCM, docs/02-architecture.md §Custodial)
   - Сохранить билет в БД
   
2. GET /tickets/:id — детали билета
3. GET /tickets/:id/qr — сгенерировать подписанный QR payload
   - Ed25519 signature (docs/05-qr-and-anti-fraud.md §QR Payload)
   - Nonce + expiration (5 минут)
   
4. POST /tickets/:id/revoke — отозвать билет

Используй SolanaConnectionService (failover) для RPC calls.
Напиши тесты. Запусти билд.
```

---

### Сессия 5 — Verify Module (критический!) ✅ `отработана`

```
Создай модуль verify в backend. Это самый критичный модуль.

Реализуй POST /verify — атомарная верификация билета на входе.

Строго по docs/05-qr-and-anti-fraud.md:
1. Декодировать Base64 QR payload
2. Проверить Ed25519 подпись
3. Проверить expiration и nonce
4. ATOMIC: SELECT FOR UPDATE → проверить статус → UPDATE tickets SET status='used'
5. Записать scan_log
6. Вернуть результат: valid/invalid + причину

Rate limiting: 120 req/min per gateId (docs/04-api-reference.md §Rate Limiting).
Scan log buffer: async flush каждые 100ms (docs/11-performance.md §Level 1).

Обязательно напиши тесты для:
- Valid ticket → 200 ✅
- Already used → 409 ❌
- Expired QR → 400 ❌
- Invalid signature → 400 ❌
- Race condition (2 concurrent requests) → только 1 проходит

Запусти тесты и убедись что все зелёные.
```

---

### Сессия 6 — WebSocket + Audit Log ✅ `отработана`

```
Реализуй WebSocket для live scan dashboard.

По docs/04-api-reference.md §WebSocket Events:
1. WS endpoint: /live
2. Подписка: JOIN room по eventId
3. При каждом scan → broadcast scan_log entry всем подписчикам
4. Fallback: GET /events/:id/scan-logs?from=<lastSeen> (polling)

Также реализуй:
- GET /events/:id/scan-logs — с пагинацией и фильтрами
- GET /events/:id/stats — количество прошедших, по гейтам, по типам

Запусти backend, открой в браузере WebSocket тест через browser tool.
```

---

## Фаза 2: Dashboard (Сессии 7-9)

### Сессия 7 — Инициализация Dashboard ✅ `отработана`

```
/init-dashboard
```

**Что получите:** Next.js проект, wallet adapter, design tokens из doc 13, page structure.

---

### Сессия 8 — Dashboard Pages ✅ `отработана`

```
Реализуй основные страницы Organizer Dashboard.

Строго по docs/13-design-system.md §Flow A и design tokens:
1. / — список ивентов (EventCard компоненты с badge статуса)
2. /events/[id] — детали ивента + ticket types (TicketTypeCard с progress bar)
3. /events/[id]/mint — форма минта (wallet address или email + seat)
4. /events/new — создание нового ивента

Каждая страница:
- Dark mode по умолчанию
- CSS Modules + CSS Variables из docs/13-design-system.md
- Шрифт Inter
- Responsive (desktop + tablet)
- Loading states, error states

Подключи к backend API (http://localhost:9000/api/v1).
Запусти, открой в браузере, проверь визуально.
```

---

### Сессия 9 — Live Dashboard ✅ `отработана`

```
Реализуй Live Dashboard для организатора.

По docs/13-design-system.md §LiveDashboard:
1. Страница /events/[id]/live
2. Карточки статистики: прошли, всего, чел/мин, отклонено
3. Прогресс-бары по гейтам
4. Таблица последних сканирований (WebSocket live update)
5. Кнопка экспорта в CSV

WebSocket подключение к backend.
Анимации: новые записи появляются с fade-in.
Звук при invalid scan (опционально).

Запусти, подключи к backend, проверь что данные приходят live.
```

---

## Фаза 2.5: Scanner (Сессии 10-12)

### Сессия 10 — Инициализация Scanner ✅ `отработана`

```
/init-scanner
```

---

### Сессия 10.5 — Email/Password Auth + Ролевая модель (backend + admin + scanner) ✅ `отработана`

```
Реализуй email/password аутентификацию с ролевой моделью.
Замени wallet-based auth на стандартный email/password во всех приложениях.

Строго по docs/16-scanner-auth.md.

=== 1. BACKEND: Prisma + Migration ===

Добавь модель User в backend/prisma/schema.prisma:
- id (uuid), email (unique), passwordHash, displayName, role (admin|organizer|scanner)
- organizerId (FK → Organizer, nullable) — привязка к организатору
- walletAddress (optional, для будущих on-chain операций)
- isActive, lastLoginAt, timestamps
- Добавь relation `users User[]` в модель Organizer

Запусти: pnpm prisma migrate dev --name add-users-table

=== 2. BACKEND: Install bcrypt ===

pnpm add bcrypt
pnpm add -D @types/bcrypt

=== 3. BACKEND: AuthService — emailLogin() ===

Добавь в auth.service.ts метод emailLogin(email, password):
- Найти user по email (where: { isActive: true })
- bcrypt.compare(password, user.passwordHash)
- Rate limit: 5 попыток/мин per email
- JWT payload: { organizerId: user.organizerId || '', wallet: user.walletAddress || '', userId: user.id, role: user.role }
- Обновить user.lastLoginAt
- Вернуть: { accessToken, expiresIn, user: { id, email, displayName, role, organizerId } }

=== 4. BACKEND: AuthController ===

Добавь POST /auth/email-login { email, password }
Добавь POST /auth/register { email, password, displayName, role } — публичный, для первичной регистрации

=== 5. BACKEND: JwtPayload ===

Обнови common/interfaces/jwt-payload.interface.ts:
- Добавь userId?: string
- Расширь role: 'organizer' | 'scanner' | 'attendee' | 'admin'

=== 6. BACKEND: RolesGuard + @Roles() ===

Создай common/guards/roles.guard.ts:
- RolesGuard implements CanActivate — проверяет role из JWT user
- Создай common/decorators/roles.decorator.ts — @Roles('organizer', 'admin')
- Если @Roles не указан — пропускать всех (обратная совместимость)

=== 7. BACKEND: UsersModule ===

Создай модуль users (UsersModule, UsersService, UsersController):
- POST /users — создать пользователя (защищён: organizer/admin only)
  - organizerId автоматически из JWT вызывающего
  - Пароль хешируется через bcrypt
- GET /users — список пользователей организатора
- DELETE /users/:id — деактивировать (isActive: false)

=== 8. BACKEND: Endpoint Scoping ===

Обнови существующие контроллеры:
- EventsController: добавь @Roles, GET /events для scanner — фильтровать по organizerId из JWT
- VerifyController: разрешить для scanner (POST /verify)
- TicketsController: @Roles('organizer', 'admin') на POST /tickets/mint

=== 9. BACKEND: Seed ===

Создай или обнови prisma/seed.ts:
- Создать admin user: email=admin@ticketing.local, password=admin123, role=admin
- Создать organizer user: email=org@ticketing.local, password=org123, role=organizer
  (привязать к первому organizer из таблицы organizers, или создать нового)

=== 10. ADMIN DASHBOARD: Убрать wallet auth ===

В admin/:
- Удали зависимости: pnpm remove @solana/wallet-adapter-base @solana/wallet-adapter-react @solana/wallet-adapter-react-ui @solana/wallet-adapter-wallets @solana/web3.js bs58
- Удали файл lib/wallet.ts (если есть)
- Перепиши lib/AuthProvider.tsx:
  - Убрать useWallet, signMessage, все Solana imports
  - State: { isAuthenticated, isLoading, user, error }
  - На маунте: проверить JWT в localStorage, декодировать, проверить exp
  - Функция login(email, password): POST /auth/email-login → api.setToken() → setState
  - Функция logout(): api.setToken(null) → setState
  - Экспортировать useAuth()
- Перепиши app/AppShell.tsx:
  - Убрать ConnectionProvider, WalletProvider, WalletModalProvider
  - Оставить: ToastProvider → AuthProvider → AuthenticatedLayout
  - AuthGate: форма с email + password input + кнопка "Войти"
    - Дизайн: dark mode, по центру экрана, стили из design system (primary gradient кнопка)
  - Header: показать user.displayName + badge с ролью вместо WalletMultiButton
  - Sidebar footer: показать user.email вместо wallet address, убрать "Devnet"

=== 11. MOBILE (Gate Scanner): Email login ===

- Обнови mobile/src/services/api.ts:
  - Добавь emailLogin(email, password): POST /auth/email-login → setToken()
  - Убрать функции getNonce() и login() (wallet-based)
- Обнови mobile/src/screens/LoginScreen.tsx:
  - Замени wallet input на два поля: email + password
  - Кнопка "Войти" → emailLogin() → navigate('EventSelect')
  - Убрать все упоминания wallet/nonce/signature

=== ПРОВЕРКИ ===

1. Backend: pnpm build — должен пройти без ошибок
2. Admin: pnpm build — должен пройти без ошибок
3. Mobile: npx tsc --noEmit — 0 ошибок
4. Запусти backend → попробуй POST /auth/email-login с admin@ticketing.local/admin123
5. Открой admin в браузере → убедись что форма email/password показывается
6. Залогинься → убедись что Dashboard загружается
```

---

### Сессия 11 — Scanner Screens ✅ `отработана`

```
Реализуй экраны Gate Scanner (Expo).

По docs/13-design-system.md §Flow C:
1. LoginScreen — JWT авторизация (email/password или scan admin QR)
2. EventSelectScreen — выбор ивента + gate ID (dropdown)
3. ScannerScreen — камера с viewfinder overlay
   - Автофокус
   - QR detection → вызов POST /verify
4. ScanResultOverlay — полноэкранный результат:
   - ✅ зелёный (valid) — 2 sec → auto-return
   - ❌ красный (invalid/used) — 2 sec → auto-return
   - ⚠️ жёлтый (offline) — 2 sec → auto-return
   - Sound: valid.mp3 / invalid.mp3
   - Haptics: Haptics.notificationAsync(Success/Error/Warning)

React Native theme из docs/13-design-system.md §React Native Theme.
Запусти через Expo Go, протестируй сканирование.
```

---

### Сессия 12 — Offline Mode ⏸ `отложена` — реализовать после MVP

```
Реализуй offline mode для Gate Scanner.

По docs/05-qr-and-anti-fraud.md §Offline Strategy:
1. Три политики: pessimistic (block), optimistic (allow + log), time-window (allow if minted < 24h ago)
2. Кэш: при запуске загрузить все билеты ивента в SQLite
3. Offline verify: проверить Ed25519 подпись + expiration + nonce локально
4. Delta sync: при восстановлении связи — отправить все offline scans на backend
5. Conflict resolution: если билет уже used на сервере → пометить конфликт

UI индикатор: ● Online / ⚠️ Offline в header scanner.
Настройка политики per event на бэкенде.

Протестируй: отключи WiFi → отсканируй → включи WiFi → проверь sync.
```

---

## Фаза 2.6: Attendee Wallet (Сессия 13)

### Сессия 13 -- Attendee Wallet PWA --> `merged` -- перенесено в frontend/ `/my/*` (см. С.30)

```
ПРОМТ УСТАРЕЛ. Функционал attendee-wallet перенесен в frontend/ (роуты /my/*).
См. Сессию 30 -- Личный кабинет (/my/*).
```

---

## Фаза 3: Integration + Deploy (Сессии 14-15)

### Сессия 14 — E2E Tests ⏸ `отложена` — реализовать перед deploy

```
Напиши E2E тесты для полного цикла:

1. Организатор:
   - Логин через email/password -> создать ивент -> создать ticket type -> активировать
   
2. Минт:
   - Заминтить билет -> получатель получает email со ссылкой

3. Верификация:
   - Получить QR -> POST /verify -> статус "used"
   - Повторный verify -> 409 "already used"
   
4. Live Dashboard:
   - WebSocket подключение -> scan event приходит

Используй Jest supertest для API.
Запусти все тесты, покажи результат.
```

---

### Сессия 15 — Deployment ⏸ `отложена`

```
Настрой deployment по docs/07-deployment.md:

1. Docker Compose для локальной разработки:
   - PostgreSQL 16
   - Redis 7
   - Backend (NestJS)

2. Production deployment:
   - Backend → Dockerfile + Render/Fly.io
   - Dashboard → Vercel
   - Database → Neon (free tier)
   - RPC → Helius (free tier)

3. CI/CD:
   - GitHub Actions: lint + test + build на каждый PR
   
4. Environment variables по docs/07-deployment.md §Environment Variables

Создай все конфиги. Проверь docker-compose up.
```

---

## Фаза 5: Payments + Marketplace (Post-Grant, Сессии 16-20)

### Сессия 16 — Payment Orchestrator ⚠️ `scaffold` — модуль создан, service = TODO

```
Создай модуль payments в backend.

По docs/12-payments-and-marketplace.md §Payment Orchestrator:
1. PaymentOrchestratorService — стратегия pattern для 4 gateways
2. Order lifecycle: pending → processing → paid → minting → completed
3. Reservation: atomic slot reserve с TTL 15 мин
4. expireOrders cron job (каждую минуту)

Реализуй только orchestrator + order management.
Конкретные gateways — в следующих сессиях.

Тесты: create order, expire order, idempotency.
```

---

### Сессия 17 — Payment Gateways ⚠️ `scaffold` — модуль создан, service = TODO

```
Реализуй 4 payment gateway в модуле payments.

По docs/12-payments-and-marketplace.md:
1. SOL: verifySolPayment() — проверка TX on-chain
2. Kaspi QR: KaspiPayService — создание QR, webhook обработка
3. Stripe: StripePayService — PaymentIntent + webhook
4. CloudPayments: CloudPaymentsService — charge + callback

Webhook idempotency через Redis SET NX (docs/11-performance.md §Webhook Idempotency).
Webhook signature verification для каждого provider.

Тесты для каждого gateway (mock external API).
```

---

### Сессия 18 — Public Purchase Page ⚠️ `scaffold` — зависит от S.16-17

```
Создай публичную страницу покупки билета.

По docs/17-frontend-primary-market.md §Checkout и docs/13-design-system.md §Flow D:
1. GET /events/:id/public — публичная страница (SSR для SEO)
2. Выбор типа билета (карточки с ценой и остатком)
3. Выбор способа оплаты (PaymentSelector компонент)
4. Kaspi QR: показать QR через iframe/image
5. Stripe: Elements checkout
6. SOL: Phantom popup
7. Статус заказа (polling каждые 3 сек)
8. Success screen: "Билет оплачен, NFT минтится..."

Важно: endpoint purchase — публичный, без JWT.
Rate limiting: 60 req/min per IP.

Запусти, пройди полный flow покупки (devnet SOL).
```

---

### Сессия 19 — Marketplace (вторичный рынок) ⚠️ `scaffold` — модуль создан, service = TODO

```
Создай модуль marketplace в backend + UI.

По docs/12-payments-and-marketplace.md §Secondary Market:
1. POST /marketplace/listings — создать листинг (seller = owner)
2. GET /marketplace/events/:id/listings — список на продажу
3. POST /marketplace/listings/:id/buy — купить
4. DELETE /marketplace/listings/:id — отменить

Business logic:
- Price ceiling + floor из resale_policies
- Royalty distribution: seller 87.5% / organizer 10% / platform 2.5%
- NFT transfer: SPL token transfer + ATA creation
- Resale только для transferable ticket types

UI:
- Секция "Вторичный рынок" на публичной странице
- Кнопка "Продать" в ЛК (/my/tickets/:id)

Тесты: list, buy, price ceiling enforcement, royalty calculation.
```

---

### Сессия 20 — Queue Minting + Performance ⚠️ `частично` — mail отправка есть, BullMQ queue нет

```
Оптимизируй систему для production-grade performance.

По docs/11-performance.md:
1. Queue-based minting (BullMQ):
   - MintQueueService: добавляет задачу в очередь
   - MintProcessor: worker, 3 retry с exponential backoff
   - Order status → "minting" → "completed" по событию из worker
   
2. Level 1 — Async Scan Logs:
   - ScanLogBufferService: batch INSERT каждые 100ms
   
3. Level 2 — Optimistic Locking:
   - UPDATE tickets SET status='used' WHERE status='active' RETURNING *
   
4. Level 3 — Redis Ticket Cache:
   - TicketCacheService: cache-aside для hot tickets

Настрой k6 load test:
- /verify: target 10k RPS, p99 < 50ms
- /purchase: target 1k RPS

Запусти тест, покажи результаты.
```

---

## Bonus: GitHub Preparation (Сессия 21)

```
Подготовь проект для публикации на GitHub.

1. LICENSE (MIT)
2. CONTRIBUTING.md:
   - How to setup dev environment
   - Code style (prettier, eslint)
   - PR process
   - Architecture decision records link to docs/
3. .github/ISSUE_TEMPLATE/ (bug, feature request)
4. .github/workflows/ci.yml (lint + test + build)
5. Root README.md:
   - Hero banner/badge row
   - 30-sec description
   - Features list
   - Quick Start (link to docs/08-quickstart.md)
   - Screenshots (dashboard, scanner, wallet)
   - Architecture diagram
   - Документация (link to docs/README.md)
   - License, Contributing, Star button

Всё на английском (международная аудитория).
```

---

## Фаза 4: Frontend — Primary Market (Сессии 22-25)

> Публичное Next.js-приложение для покупателей: афиша, страница мероприятия, покупка билета.
> Полная спецификация — в [docs/17-frontend-primary-market.md](./17-frontend-primary-market.md).

### Сессия 22 — Инициализация Frontend

```
Создай публичный Next.js frontend для покупки билетов.

=== Инициализация ===

cd crypto-ticketing
npx -y create-next-app@latest ./frontend \
  --typescript --app --src-dir --no-tailwind --eslint --import-alias "@/*"

=== Структура (по docs/17-frontend-primary-market.md) ===

Создай файловую структуру:
  src/app/layout.tsx           — Root layout (Inter font через next/font, CSS Variables из docs/13-design-system.md, dark mode default)
  src/app/page.tsx             — Афиша (ISR, revalidate: 60)
  src/app/events/[slug]/page.tsx — Страница мероприятия (SSR dynamic)
  src/app/not-found.tsx        — Custom 404
  src/app/error.tsx            — Global error boundary
  src/styles/globals.css       — Все CSS Variables из docs/13-design-system.md §Design Tokens
  src/lib/api.ts               — fetch-обёртка для Backend API (NEXT_PUBLIC_API_URL)
  src/lib/types.ts             — TypeScript interfaces из docs/17-frontend-primary-market.md §TypeScript Interfaces
  src/lib/config.ts            — ENV variables
  src/lib/formatters.ts        — formatPrice(), formatDate(), truncateAddress()

=== Компоненты UI ===

По docs/13-design-system.md создай base компоненты:
  src/components/ui/Button.tsx     — variants: primary, secondary, ghost, danger; sizes: sm, md, lg
  src/components/ui/Badge.tsx      — status badges (draft, active, sold, etc.)
  src/components/ui/Skeleton.tsx   — loading skeleton
  src/components/ui/Spinner.tsx    — loading spinner
  src/components/layout/Header.tsx — логотип + поиск + навигация
  src/components/layout/Footer.tsx — ссылки, копирайт

=== Root Layout ===

Dark mode по умолчанию. Шрифт Inter через next/font. CSS Variables applied на :root.
Header + main + Footer.

=== Проверки ===

1. pnpm build — 0 ошибок
2. pnpm dev — открой http://localhost:3001 (или свободный порт, не 3000 — занят admin)
3. Открой в браузере — должен быть тёмный фон, шрифт Inter, Header + Footer отображаются.
```

---

### Сессия 23 — Афиша и Страница мероприятия

```
Создай публичные страницы для афиши и просмотра мероприятия.

Строго по docs/17-frontend-primary-market.md §Детальное описание страниц.

=== 1. Backend: Публичные endpoints ===

Добавь в backend публичные endpoints (без JWT):

GET /events/public
  - Query: ?status=active&city=&category=&page=1&limit=12&search=
  - Response: { data: PublicEvent[], total: number, page: number }
  - Фильтрация по status='active', сортировка по start_at ASC
  - Пагинация: offset/limit

GET /events/public/:slug
  - Ищет по slug (добавь поле slug в events)
  - Response: PublicEvent с вложенными ticketTypes (только available > 0 или все)
  - Включает organizer.displayName

Добавь поля в таблицу events (migration):
  - slug VARCHAR(255) UNIQUE
  - category VARCHAR(50)
  - city VARCHAR(100)
  - address TEXT
  - is_featured BOOLEAN DEFAULT false

Сгенерируй slug из title (slugify: lowercase, transliterate кириллицы, дефисы).

=== 2. Frontend: Афиша (/) ===

src/app/page.tsx (Server Component, ISR revalidate: 60):
  - Hero-баннер: featured событие (is_featured: true) с CTA «Купить»
  - CategoryFilter (client): кнопки-фильтры [Все, Концерты, Спорт, Выставки, Образование]
  - EventGrid: адаптивная сетка карточек (4 колонки desktop, 2 tablet, 1 mobile)
  - EventCard: изображение, название, дата, venue, минимальная цена, кнопка «Купить»
  - Пагинация: «Показать ещё» (load more)

=== 3. Frontend: Страница мероприятия (/events/[slug]) ===

src/app/events/[slug]/page.tsx (SSR dynamic, no cache):
  - EventHero: большой баннер/изображение
  - EventDetails: название, дата, время, место, описание
  - EventCountdown (client): обратный отсчёт до начала
  - TicketTypeSelector: карточки типов билетов (цена в ₸ и SOL, остаток, прогресс-бар, кнопка «Купить»)
  - OrganizerInfo: имя организатора
  - Кнопка «Купить» → ведёт на /events/[slug]/purchase?type={typeId}

=== 4. SEO ===

generateMetadata() для обеих страниц.
JSON-LD (schema.org/Event) на странице мероприятия.
sitemap.ts — динамический sitemap.xml со всеми активными ивентами.
robots.ts — разрешить /, запретить /orders/ и /api/.

=== Проверки ===

1. Backend: pnpm build — 0 ошибок
2. Frontend: pnpm build — 0 ошибок
3. Создай тестовый ивент через admin → проверь что он появляется на афише
4. Открой страницу ивента → проверь SEO meta tags (View Source)
5. Проверь responsive: mobile (375px), tablet (768px), desktop (1280px)
```

---

### Сессия 24 — Purchase Flow (Покупка)

```
Реализуй checkout flow — покупка билета на публичном сайте.

Строго по docs/17-frontend-primary-market.md §Checkout и docs/12-payments-and-marketplace.md §Primary Sale.

=== 1. Страница Checkout (/events/[slug]/purchase) ===

src/app/events/[slug]/purchase/page.tsx:
  - SSR wrapper + Client Components для формы и оплаты
  - URL параметр: ?type={ticketTypeId} — предвыбранный тип

CheckoutForm (client component) — state machine:
  idle → validating → creating → order_created → awaiting_payment → paid → minting → completed

Шаг 1 — Выбор билета:
  - TicketTypeCard выбранного типа (цена, остаток)
  - Количество (counter: - 1 +), максимум 5
  - Место (dropdown или input, опционально)

Шаг 2 — Контактные данные:
  - Email* (обязательно)
  - Телефон (опционально)
  - React Hook Form + Zod валидация

Шаг 3 — Способ оплаты (PaymentSelector):
  - Kaspi QR → KaspiQrModal: показать QR-изображение для сканирования
  - Bank card → StripeCheckout: Stripe Elements embedded form
  - SOL → PhantomPayButton: подключение Phantom + отправка SOL

Шаг 4 — Итого (OrderSummary):
  - Тип × количество, цена, сервисный сбор (если есть)
  - CountdownTimer: 15 мин TTL заказа
  - Кнопка «Оплатить {сумма} ₸»

=== 2. Логика оплаты ===

При нажатии «Оплатить»:
  POST /events/:eventId/purchase → получить orderId + paymentData
  В зависимости от метода:
  - kaspi: показать QR из paymentData.kaspiQrImage → начать polling GET /orders/:orderId
  - stripe: инициализировать Stripe Elements с clientSecret → после успеха → polling
  - sol: открыть Phantom → sendTransaction → POST /orders/:orderId/confirm-sol → polling

OrderStatusPoller (client):
  - Каждые 3 секунды: GET /orders/:orderId
  - Показывать прогресс: pending → paid → minting → completed
  - При completed → redirect на /orders/:orderId/success
  - При expired → показать «Заказ истёк»

=== 3. Страница статуса (/orders/[orderId]) ===

src/app/orders/[orderId]/page.tsx:
  - Progress-bar: создан → оплата → подтверждение → минт NFT → готово
  - Детали заказа
  - Таймер до истечения (если pending)
  - Кнопка «Отменить» (если pending)

=== 4. Страница успеха (/orders/[orderId]/success) ===

src/app/orders/[orderId]/success/page.tsx:
  - ✅ «Билет оплачен!»
  - Информация о билете: ивент, тип, место, mint address
  - «Билет отправлен на email»
  - CTA: «Открыть мой билет →» (ссылка на /my/tickets/:id)
  - CTA: «Скачать QR»
  - CTA: «Вернуться к афише»

=== 5. Безопасность ===

  - reCAPTCHA v3 / Turnstile на POST /purchase
  - Валидация формы: client (Zod) + server (backend DTO)
  - CORS: разрешить только NEXT_PUBLIC_BASE_URL

=== Проверки ===

1. Frontend: pnpm build — 0 ошибок
2. Пройди полный flow: Афиша → Ивент → Купить → Выбрать Kaspi → Оплатить → Statус → Success
3. Проверь expired order flow (подожди 15 мин или сократи TTL для теста)
4. Проверь мобильный вид на 375px ширине
5. Проверь что при перезагрузке /orders/:id статус корректно подгружается (SSR)
```

---

### Сессия 25 — SEO, Performance, Polish

```
Оптимизируй frontend для production: SEO, performance, UX polish.

=== 1. SEO финализация ===

  - Проверь что все страницы имеют уникальные title и description
  - Open Graph images: для каждого ивента используй event.imageUrl
  - Twitter card meta tags
  - Canonical URLs на всех страницах
  - Structured data (JSON-LD schema.org/Event) — проверь через Google Rich Results Test
  - sitemap.xml — все активные ивенты, обновление при изменении
  - robots.txt — корректные правила

=== 2. Performance ===

  - next/image для всех изображений (lazy loading, responsive srcset, priority для hero)
  - Dynamic imports: PaymentSelector, KaspiQrModal, StripeCheckout загружаются lazy
  - Preload шрифта Inter
  - Resource hints: preconnect к API_URL
  - Проверь bundle size: npm run build → Next.js покажет размеры страниц
  - Цель: First Load JS < 100 KB на page

=== 3. UX Polish ===

  - Skeleton loading: карточки ивентов, детали ивента
  - Error states: сеть недоступна, билеты закончились, заказ не найден
  - Empty states: «Мероприятий не найдено» с CTA
  - Toast notifications: успех покупки, ошибки
  - Анимации: fade-in для карточек, slide-up для модалок
  - Hover эффекты: карточки ивентов, кнопки
  - Focus states: outline для accessibility
  - Mobile: sticky CTA «Купить» на странице ивента

=== 4. Analytics ===

  - Google Analytics 4: pageview, purchase, add_to_cart events
  - GTM: data layer push при создании заказа и успешной оплате
  - Conversion tracking: lead_submit event при POST /purchase

=== 5. Lighthouse аудит ===

  Запусти Lighthouse на:
  - Главная (/)
  - Страница ивента (/events/[slug])
  - Цели: Performance > 90, SEO > 95, Accessibility > 90, Best Practices > 90

=== Проверки ===

1. pnpm build — 0 ошибок, 0 warnings
2. Lighthouse scores > 90 на ключевых страницах
3. Mobile usability — проверь на 375px
4. JSON-LD валидация через schema.org validator
5. Sitemap доступен по /sitemap.xml
```

---

### Сессия 26 — Venue Hall Builder & Seatmap

```
Реализуй модуль конструктора залов и визуального выбора мест.

Строго по docs/17-frontend-primary-market.md §Venue Hall Builder.

=== 1. Backend: Модель данных ===

Добавь таблицы в Prisma schema + миграция:

  venues          — залы (JSON layout, dimensions, organizer)
  venue_seats     — денормализованные места (section, row, seat, координаты)
  event_seats     — статусы мест per event (available/locked/sold)

Добавь venue_id (nullable) в events.

Endpoints:
  POST /admin/venues           — создать зал (JWT, organizer)
  PUT  /admin/venues/:id       — обновить схему зала (JWT)
  GET  /venues/:id/layout      — JSON-схема (публичный, CDN 300s)
  GET  /venues/:id/seats/availability — статусы мест (no-cache)
  POST /venues/:id/seats/lock  — Redis NX EX 600 + DB update (10 мин TTL)
  POST /venues/:id/seats/unlock — разблокировать
  WS   /venues/:id/seats/live  — real-time обновления статусов

Seat Lock Flow (concurrent access):
  1. Redis SET seat:{eventId}:{seatId} NX EX 600
  2. Если ОК → UPDATE event_seats status='locked', locked_until=+10min
  3. Если FAIL → 409 Conflict, показать «Место временно занято»
  4. WebSocket broadcast → обновить карту у всех пользователей

Cron каждые 30 сек: разблокировка expired locks
  WHERE status='locked' AND locked_until < NOW()
  → UPDATE status='available' + WS broadcast

=== 2. Admin: SeatmapBuilder (admin/) ===

Страница: /venues/new, /venues/:id/edit

SeatmapBuilder (client component):
  - Canvas: SVG viewBox с drag & drop секций
  - Toolbar: + Секция, + Ряд, Undo/Redo, Сетка, Фон, Удалить
  - Properties Panel: тип секции (seated/standing), привязка ticket_type, рядов/мест, кривизна, цвет
  - Сохранение: JSON layout → POST/PUT /admin/venues
  - При сохранении: денормализовать места в venue_seats (bulk insert)

=== 3. Frontend: SeatmapViewer (frontend/) ===

Компоненты (src/components/seatmap/):
  SeatmapViewer.tsx   — SVG рендер, pinch-zoom + pan
  SeatNode.tsx        — одно место (цвет по статусу: available/locked/sold/selected)
  SeatLegend.tsx      — легенда цветов
  SeatTooltip.tsx     — hover/tap тултип (ряд, место, цена)
  ZoomPanControls.tsx — кнопки zoom + reset
  MiniMap.tsx         — миникарта для больших залов (> 1000 мест)

Интеграция на странице мероприятия (/events/[slug]):
  - Если event.venueLayout → показать SeatmapViewer вместо TicketTypeSelector
  - Клик на место → выделить, показать цену, sticky CTA «Купить»
  - При клике «Купить» → POST /venues/:id/seats/lock → redirect checkout с seat_id

Real-time:
  - WebSocket подписка на venue:{id}:seats
  - При получении обновления → перерисовать затронутые места
  - Если место выбрано другим → анимация fade → показать «Место занято»

Performance (большие залы):
  - Viewport culling: рендерить только видимые места
  - Группировка по секциям: lazy-load секции при zoom
  - Debounce touch events (60fps target)
  - Залы > 5000 мест: server-side pre-render SVG skeleton + client hydration

=== 4. Checkout интеграция ===

Обнови CheckoutForm:
  - Если есть seat_id → показать «Ряд X, Место Y» в OrderSummary
  - POST /purchase body: { ..., seatId: 'uuid' }
  - Backend: при создании заказа → проверить lock → связать seat с order
  - После оплаты: UPDATE event_seats status='sold', ticket_id=...

=== Проверки ===

1. Backend: pnpm build — 0 ошибок
2. Admin: создай тестовый зал (3 секции, 100 мест) → сохрани
3. Привяжи зал к ивенту → открой страницу ивента → проверь seatmap
4. Выбери место → перейди к checkout → оплати → место стало sold
5. Открой 2 браузера: выбери место в одном → проверь что locked в другом
6. Дождись expired lock (или сократи TTL) → место разблокировалось
7. Mobile: pinch-zoom + tap на место работает на 375px
```

---

## Методология: Промпт для разработки нового функционала

> Универсальный шаблон для поэтапной разработки любой новой фичи с AI-агентом.
> Используйте как чеклист при создании промптов для новых сессий.

### Этап 1: Анализ и Планирование

```
Проанализируй задачу и создай план реализации.

1. Изучи существующую документацию:
   - Прочитай docs/ — какие модули уже описаны
   - Прочитай .agents/AGENTS.md — правила и стандарты проекта
   - Определи, какие существующие модули затрагивает новая фича

2. Создай implementation_plan.md:
   - Цель фичи (что делает, для кого)
   - Список затрагиваемых файлов (новые, модифицируемые)
   - Зависимости (какие модули нужны, какие npm-пакеты)
   - Модель данных (новые таблицы/поля, миграции)
   - API endpoints (новые/изменённые, request/response)
   - Компоненты UI (новые, с wireframes)
   - Риски и edge-cases

3. Покажи план на ревью. Не начинай кодить до утверждения.
```

### Этап 2: Backend (Data + API)

```
Реализуй backend-часть фичи.

=== Шаг 1: Модель данных ===
  - Добавь/измени Prisma schema (schema.prisma)
  - Создай миграцию: pnpm prisma migrate dev --name <descriptive-name>
  - Обнови seed если нужны тестовые данные

=== Шаг 2: Сервис ===
  - Создай/обнови Service (бизнес-логика)
  - Следуй существующим паттернам проекта
  - Обработка ошибок: ConflictException, NotFoundException, BadRequestException
  - Логирование: this.logger.log/warn/error

=== Шаг 3: Controller ===
  - Создай/обнови Controller (REST endpoints)
  - DTO с class-validator декораторами
  - Swagger-аннотации (@ApiTags, @ApiOperation, @ApiResponse)
  - Guards: JwtAuthGuard, @Roles() где нужно

=== Шаг 4: Проверка ===
  - pnpm build — 0 ошибок
  - Напиши unit тесты для Service
  - Запусти тесты: pnpm test
  - Проверь endpoint через curl или browser tool
```

### Этап 3: Frontend (UI + Интеграция)

```
Реализуй frontend-часть фичи.

=== Шаг 1: Компоненты ===
  - Создай UI-компоненты по design system (docs/13-design-system.md)
  - CSS Modules + CSS Variables
  - Dark mode по умолчанию
  - Responsive: mobile → tablet → desktop
  - Loading, error, empty states

=== Шаг 2: Страницы ===
  - Создай/обнови page.tsx
  - Server Components по умолчанию
  - 'use client' только для интерактивных частей
  - generateMetadata() для SEO
  - Fetch данных из backend API

=== Шаг 3: Интеграция ===
  - Подключи к backend API через lib/api.ts
  - Обработка ошибок (try/catch, error boundary)
  - Optimistic updates где уместно
  - Toast уведомления при действиях

=== Шаг 4: Проверка ===
  - pnpm build — 0 ошибок
  - Открой в браузере, пройди flow визуально
  - Проверь на мобильном размере (375px)
  - Lighthouse: Performance > 85
```

### Этап 4: Ревью и Доработка

```
Проведи ревью реализованной фичи как senior developer.

1. Code Review:
   - Перечитай ВСЕ созданные/изменённые файлы
   - Проверь: нет ли race conditions, memory leaks, N+1 queries
   - Проверь: все DTO валидируются
   - Проверь: нет hardcoded значений (должны быть в ENV/config)
   - Проверь: error handling — все ошибки имеют читаемые сообщения

2. Тестирование:
   - Пройди happy path от начала до конца
   - Пройди edge cases: пустые данные, невалидный input, отсутствующие данные
   - Проверь concurrent access (если применимо)
   - pnpm build во всех затронутых проектах

3. Документация:
   - Обнови docs/ если добавлены новые endpoints, модели, flows
   - Обнови AI Playbook если нужна новая сессия
   - Обнови README если поменялись Environment Variables

4. Финальный чеклист:
   [ ] Билд проходит без ошибок
   [ ] Тесты проходят
   [ ] Нет console.log в production-коде
   [ ] Нет TODO без описания
   [ ] Responsive работает
   [ ] SEO meta tags на новых страницах
```

### Шаблон: промпт для новой сессии

```
[НАЗВАНИЕ ФИЧИ]

=== Контекст ===
Прочитай docs/[номер]-[название].md — полная спецификация.
Фича зависит от: [список модулей/сессий].

=== Backend ===
[описание изменений в backend]

=== Frontend ===
[описание изменений в frontend]

=== Mobile ===
[описание изменений в мобильном приложении, если есть]

=== Проверки ===
1. Backend: pnpm build — 0 ошибок
2. Frontend: pnpm build — 0 ошибок
3. [конкретные проверки для этой фичи]
4. [визуальные проверки]
```

---

## Правила эффективной работы с AI

| # | Правило | Почему |
|---|---------|--------|
| 1 | **Один промпт = одна фича** | AI теряет контекст при больших запросах |
| 2 | **Ссылайтесь на docs/** | AI напишет код точно по спецификации |
| 3 | **Просите "запусти и проверь"** | AI сразу найдёт и пофиксит ошибки |
| 4 | **Проверяйте визуально** | Попросите "открой в браузере и сделай скриншот" |
| 5 | **Не пропускайте фазы** | Фаза 2 зависит от Фазы 1 |
| 6 | **Если AI застрял — дайте контекст** | "Посмотри ошибку в терминале" |
| 7 | **Используйте /workflows** | Они standardize инициализацию |
| 8 | **Сначала план — потом код** | Этап 1 (Анализ) предотвращает переделки |
| 9 | **Ревью после каждой фичи** | Этап 4 ловит баги до того, как они накопятся |
| 10 | **Документируй сразу** | Обновляй docs/ параллельно с кодом, не откладывай |

## Ожидаемые сроки

| Фаза | Сессий | Дней | Результат | Статус |
|------|--------|------|-----------|--------|
| Backend Core | 6 | 2-3 | Работающий API с verify | Done |
| Dashboard | 3 | 1-2 | Панель организатора | Done |
| Scanner | 2+1 | 1-2 | Мобильный сканер + auth | Done (S.12 отложена) |
| Wallet -> ЛК | 1 | 0.5 | Мои билеты + QR (внутри frontend/) | merged в S.30 |
| Deploy | 1 | 0.5 | Docker + CI/CD | Отложена |
| **Итого MVP** | **15** | **~7** | **Полный kit для гранта** | **Done (основа)** |
| Payments | 5 | 2-3 | 4 gateway + marketplace | scaffold |
| Frontend Primary | 4 | 2 | Публичный сайт покупки | Не начато |
| Venue / Seatmap | 1 | 1 | Конструктор залов | Не начато |
| Post-Review | 3 | 1-2 | Venue backend + миграции | Не начато |
| **Monetization** | **2** | **1** | **Service fee + Settlement** | Новые (S.31-32) |
| **Platform Features** | **4** | **2-3** | **Onboarding, Refunds, Notifications, Analytics** | Новые (S.33-36) |
| **Infrastructure** | **4** | **2** | **i18n, Upload, Monitoring, Search** | Новые (S.37-40) |
| **Итого Full** | **39** | **~20** | **Production-ready** | |

---

## Фаза 5.5: Post-Review Fixes (Сессии 27-29)

> Доработки по результатам архитектурного ревью документации.
> Не модифицируют старые промты — добавляются итерационно.

### Сессия 27 — Venue Module Backend + Prisma Migration

```
Создай модуль venues в backend.

=== Контекст ===
Прочитай docs/03-data-model.md §venues, §venue_seats, §event_seats — модель данных.
Прочитай docs/04-api-reference.md §Venue Endpoints — API контракт.
Прочитай docs/17-frontend-primary-market.md §Venue Hall Builder — архитектура.

=== Prisma Schema ===
Добавь 3 модели в schema.prisma:
- Venue (id, organizerId, name, layout JSONB, totalSeats, width, height, backgroundUrl, isTemplate)
- VenueSeat (id, venueId, sectionId, rowLabel, seatLabel, seatIndex, x, y, priceOverride, isDisabled)
  Unique: (venueId, sectionId, rowLabel, seatLabel)
- EventSeat (id, eventId, venueSeatId, status, lockedBy, lockedUntil, ticketId)
  Unique: (eventId, venueSeatId)

Добавь в Event модель:
- slug (String, unique, nullable)
- category (String, nullable)
- city (String, nullable)
- address (String, nullable)
- coordinates (Json, nullable)
- isFeatured (Boolean, default false)
- tags (String[])
- venueId (String, nullable, references Venue)

Создай migration: npx prisma migrate dev --name add_venues_and_public_fields

=== VenuesModule ===
1. VenuesService:
   - create(dto) — сохранить venue + bulk insert venue_seats (денормализация layout)
   - update(id, dto) — разрешить только если нет active events с этим venueId
   - getLayout(id) — публичный
   - getAvailability(venueId, eventId) — map<seatId, status>, не кэшировать
   - lockSeat(venueId, eventId, seatId) — Redis SET NX EX 600 + DB update (atomic)
   - unlockSeat(venueId, eventId, seatId) — проверить владельца lock

2. VenuesController:
   - POST /admin/venues 🔒
   - PUT  /admin/venues/:id 🔒
   - GET  /venues/:id/layout (public, Cache-Control: 5min)
   - GET  /venues/:id/seats/availability?eventId= (public, no-cache)
   - POST /venues/:id/seats/lock (public)
   - POST /venues/:id/seats/unlock (public)

3. SeatsGateway (WebSocket):
   - WS /venues/:id/seats/live?eventId=
   - Events: seat_locked, seat_unlocked, seat_sold, batch_update

4. Cron: unlockExpiredSeats каждые 30 сек

=== Тесты ===
- VenuesService — create, lockSeat (success + conflict), unlockExpiredSeats
- Concurrent lock test (2 requests на одно место → один 200, другой 409)

=== Проверки ===
1. pnpm build — 0 ошибок
2. prisma migrate dev — migration applied
3. Тесты проходят
```

---

### Сессия 28 — Обновление orders для seatmap + Idempotency

```
Обнови модуль orders для поддержки seatmap и idempotency.

=== Контекст ===
Прочитай docs/04-api-reference.md §Purchase Endpoints — обновлённый API (seatId + Idempotency-Key).
Прочитай docs/12-payments-and-marketplace.md §Order Lifecycle — обновлённый expireOrders.

=== Prisma Schema ===
Добавь в Order:
- seatId (String, nullable, references EventSeat)
- idempotencyKey (String, unique, nullable)

Создай migration: npx prisma migrate dev --name add_order_seat_and_idempotency

=== OrdersService ===
1. createOrder():
   - Принимать seatId и idempotencyKey
   - Если idempotencyKey уже существует → вернуть существующий order
   - Если seatId → проверить lock в event_seats (locked_by === this orderId)
   - Валидация: если event.venueId !== null, то seatId обязателен

2. expireOrders() cron:
   - В транзакции: minted_count -= 1 + event_seats.status = 'available' + order.status = 'expired'
   - Redis DEL seat:{eventId}:{seatId}
   - WebSocket broadcast seat_unlocked

=== Проверки ===
1. pnpm build + pnpm test
2. Idempotency: 2 запроса с одним ключом → один order
3. Expire: order expired → место разблокировалось
```

---

### Сессия 29 — Public Events API + Slug

```
Добавь публичные endpoints для каталога мероприятий (для frontend/).

=== Контекст ===
Прочитай docs/04-api-reference.md и docs/17-frontend-primary-market.md §Data Fetching.

=== EventsController ===
Добавь публичные endpoints (БЕЗ JWT):

1. GET /events/public — каталог
   - Query: category, city, search, page, limit, sort
   - Фильтр: status = 'active', start_at > NOW()
   - Cache: s-maxage=10, stale-while-revalidate=30

2. GET /events/public/:slug — детали
   - Join: ticket_types, venue
   - Cache: s-maxage=5

3. GET /events/public/featured — рекомендуемые

=== EventsService ===
1. Автогенерация slug: transliterate(title) + short uuid
2. getPublicCatalog() — covering index idx_events_catalog
3. getBySlug() — join ticket_types + venue

=== Проверки ===
1. pnpm build — 0 ошибок
2. curl localhost:9000/api/v1/events/public -> JSON
3. curl localhost:9000/api/v1/events/public/:slug -> детали с ticket types
```

---

### Сессия 30 — Личный кабинет (/my/*) — замена attendee-wallet

```
Реализуй личный кабинет внутри frontend/ (заменяет отдельный проект attendee-wallet/).

=== Контекст ===
Прочитай docs/17-frontend-primary-market.md §Page Map — роуты /my/*.
Прочитай docs/04-api-reference.md §Wallet Endpoints.
Прочитай docs/02-architecture.md §Custodial Wallets.

=== Страницы ===
1. /my/tickets — список моих билетов
   - Активные (с QR-кодом) / Прошедшие / Отменённые
   - Карточки с названием ивента, датой, местом

2. /my/tickets/[ticketId] — карточка билета
   - Динамический QR-код (обновляется каждые 4 мин, TTL 5 мин)
   - Информация о мероприятии (название, дата, место, тип билета)
   - Статус: active / used / revoked
   - Кнопка «Добавить в Apple/Google Wallet» (PWA install prompt)

3. /my/orders — история заказов

=== Аутентификация ===
- Вход по authToken из email-ссылки (GET /my/tickets?token=xxx)
- Token сохраняется в httpOnly cookie / localStorage
- middleware.ts: защита /my/* роутов (редирект на главную если нет токена)

=== API ===
- GET /wallet/ticket/:ticketId — данные билета (использует существующий WalletService.getTicket)
- GET /wallet/ticket/:ticketId/qr — подписанный QR (использует WalletService.generateQr)
- Backend WalletService уже реализован (130 строк), менять не нужно

=== QR-код ===
- Использовать библиотеку qrcode для рендера
- Auto-refresh: запросить новый QR за 60 сек до истечения (refreshAfter из API)
- Full-screen mode: tap на QR → полный экран + яркость max

=== Проверки ===
1. pnpm build — 0 ошибок
2. Открыть /my/tickets без токена → редирект
3. Открыть /my/tickets?token=xxx → список билетов
4. QR-код обновляется автоматически каждые 4 мин
5. Mobile: QR читается сканером на максимальной яркости
```

---

## Фаза 6: Monetization (Сессии 31-32)

> Монетизация платформы: service fee, settlement, выплаты организаторам.
> По docs/12-payments-and-marketplace.md §Монетизация и Settlement.

### Сессия 31 -- Service Fee + Price Calculation

```
Реализуй расчет сервисного сбора платформы в модуле payments.

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Монетизация и Settlement — модель комиссий.
Прочитай docs/01-overview.md §Монетизация — таблица ставок.

=== Backend ===

1. PricingService (новый сервис):
   - calculatePrice(ticketPrice, paymentMethod): PriceBreakdown
   - PriceBreakdown: { ticketPrice, serviceFee, paymentFee, total }
   - SERVICE_FEE_RATE = 0.05 (5%), configurable через ENV
   - Payment fee: Stripe 2.9%+30c, Kaspi 1.5%, SOL 0%
   - Все суммы — Math.ceil() для округления в пользу платформы

2. Обнови OrdersService.createOrder():
   - Вызывать PricingService.calculatePrice()
   - Сохранять в order: service_fee, payment_fee, total_amount
   - Показывать breakdown в ответе API

3. Prisma migration: добавь в orders:
   - service_fee DECIMAL(12,2)
   - payment_fee DECIMAL(12,2)
   - total_amount DECIMAL(12,2)

4. Обнови DTO ответа OrderResponse — включить fee breakdown

=== Frontend ===
Обнови OrderSummary в checkout:
   - Показывать: Билет × кол-во, Сервисный сбор, Итого
   - НЕ показывать payment_fee отдельно (включен в итого)

=== Проверки ===
1. pnpm build — 0 ошибок
2. Билет 5000 T: service_fee = 250, total = 5250 (Kaspi) / 5403 (Stripe)
3. Frontend: breakdown отображается корректно в checkout
```

---

### Сессия 32 -- Settlement Flow (выплаты организаторам)

```
Реализуй систему выплат организаторам.

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Settlement Flow и §Payout Policy.

=== Prisma Schema ===
Добавь модель Settlement:
- id, organizerId, eventId (nullable), grossAmount, platformFee,
  netAmount, currency, status (pending|processing|paid|failed),
  payoutMethod, payoutId, periodStart, periodEnd, paidAt, createdAt

Migration: npx prisma migrate dev --name add_settlements

=== SettlementsService ===
1. calculateSettlement(eventId):
   - Агрегировать все completed orders для event
   - gross = SUM(ticket_price * quantity)
   - platformFee = SUM(service_fee)
   - net = gross - platformFee
   - Создать запись settlement (status: pending)

2. processSettlement(settlementId):
   - Если Stripe Connect: stripe.transfers.create()
   - Если bank transfer: пометить для ручной обработки
   - Обновить status: processing -> paid

3. Cron: generateSettlements (ежедневно в 02:00)
   - Найти events WHERE end_at < NOW() - 3 days AND settlement не создан
   - Для каждого: calculateSettlement()

=== Admin: страница /settlements ===
- Таблица: организатор, ивент, gross, fee, net, статус, дата
- Фильтры: по статусу, организатору, периоду
- Кнопка «Выплатить» (для ручных выплат)

=== Проверки ===
1. pnpm build — 0 ошибок
2. После completed event через 3 дня -> settlement создается автоматически
3. Admin видит settlement в таблице
```

---

## Фаза 7: Platform Features (Сессии 33-36)

### Сессия 33 -- Organizer Onboarding

```
Реализуй self-service регистрацию организатора.

=== Backend ===
1. POST /auth/register-organizer:
   - Fields: email, password, displayName, companyName, phone, city
   - Создать User (role: organizer) + Organizer запись
   - Email verification: отправить ссылку с token
   - Пока не верифицирован — не может создавать ивенты

2. POST /auth/verify-email?token=xxx:
   - Активировать user, установить emailVerified: true

3. Prisma: добавить в users:
   - emailVerified Boolean default false
   - verificationToken String nullable

=== Frontend (/register) ===
- Форма регистрации организатора (email, пароль, имя, компания, город)
- После отправки: «Проверьте почту для подтверждения»
- Страница /verify-email?token=xxx -> подтверждение -> редирект на /login

=== Admin Dashboard ===
- Обнови login: если emailVerified = false -> показать «Подтвердите email»

=== Проверки ===
1. pnpm build — 0 ошибок
2. Зарегистрироваться -> получить email -> подтвердить -> войти -> создать ивент
3. Без верификации -> попытка создать ивент -> 403
```

---

### Сессия 34 -- Refund Flow

```
Реализуй полный flow возвратов.

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Refund и §При отмене мероприятия.

=== Backend: RefundsService ===
1. refundOrder(orderId, reason):
   - Проверить: order status = completed, event не прошел
   - По payment_method -> вызвать соответствующий refund API
   - Kaspi: KaspiPayService.refund(paymentId)
   - Stripe: stripe.refunds.create({ payment_intent })
   - SOL: solPay.transferSol(treasury -> buyer)
   - Обновить order: payment_status = 'refunded', status = 'cancelled'
   - Ticket: status = 'revoked'
   - Если seatId: event_seats.status = 'available' + Redis DEL + WS broadcast
   - minted_count -= 1

2. POST /orders/:id/refund (покупатель) -- refund window 72ч
3. POST /admin/orders/:id/refund (admin) -- без ограничений

4. batchRefundByEvent(eventId):
   - При POST /events/:id/cancel: все completed orders -> refund
   - Обработка в очереди (BullMQ) для batch > 50 orders

=== Frontend ===
- Кнопка «Вернуть билет» на /orders/:id (если в refund window)
- Модальное подтверждение
- Статус «Возврат обрабатывается...» -> «Средства возвращены»

=== Проверки ===
1. pnpm build — 0 ошибок
2. Купить билет -> вернуть в течение 72ч -> order refunded, ticket revoked
3. Отменить ивент -> все заказы refunded
4. Попробовать refund после 72ч -> 400 «Refund window expired»
```

---

### Сессия 35 -- Email Notifications (расширенные)

```
Расширь модуль mail для полного набора уведомлений.

=== Контекст ===
Backend MailService уже реализован (отправка билета после mint).
Нужно добавить новые шаблоны и триггеры.

=== Шаблоны email (HTML) ===
1. ticket-purchased.hbs -- подтверждение покупки (детали заказа, ссылка на билет)
2. event-reminder.hbs -- напоминание за 24ч (дата, время, место, ссылка на QR)
3. event-changed.hbs -- изменение расписания (старое vs новое время)
4. event-cancelled.hbs -- отмена мероприятия (причина, информация о возврате)
5. refund-processed.hbs -- возврат обработан (сумма, метод, сроки зачисления)
6. organizer-welcome.hbs -- приветствие нового организатора
7. settlement-paid.hbs -- выплата организатору проведена

=== Триггеры ===
- После оплаты order -> ticket-purchased
- Cron (ежедневно 10:00): events WHERE start_at BETWEEN NOW() AND NOW()+24h -> event-reminder
- При PATCH /events/:id (изменение даты) -> event-changed всем ticket holders
- При POST /events/:id/cancel -> event-cancelled всем ticket holders
- После refund -> refund-processed
- После register-organizer -> organizer-welcome
- После settlement paid -> settlement-paid

=== Проверки ===
1. pnpm build — 0 ошибок
2. Проверить каждый шаблон через MailService.sendMail() с тестовыми данными
3. Cron reminder: создать ивент на завтра -> проверить что reminder отправлен
```

---

### Сессия 36 -- Admin Analytics Dashboard

```
Реализуй аналитику для организатора в admin dashboard.

=== Backend: AnalyticsService ===
1. GET /analytics/events/:id/sales:
   - Воронка: просмотры -> orders created -> paid -> completed
   - Продажи по дням (chart data)
   - Revenue: gross, fees, net
   - По типам билетов: количество, revenue
   - По способам оплаты: Kaspi %, Stripe %, SOL %

2. GET /analytics/events/:id/attendance:
   - Входы по времени (heatmap data, bins по 15 мин)
   - По гейтам
   - Invalid scans (причины)

3. GET /analytics/organizer/summary:
   - Total events, total tickets sold, total revenue
   - Trending: сравнение с прошлым периодом

=== Admin Dashboard: /events/[id]/analytics ===
- Карточки: продано, revenue, конверсия, средний чек
- График продаж по дням (line chart, Recharts или Chart.js)
- Воронка продаж (funnel chart)
- Heatmap времени входа
- Таблица: продажи по типам билетов
- Экспорт в CSV

=== Проверки ===
1. pnpm build — 0 ошибок
2. Создать ивент с продажами -> открыть analytics -> графики отображаются
3. CSV export скачивается и содержит корректные данные
```

---

## Фаза 8: Infrastructure (Сессии 37-40)

### Сессия 37 -- i18n (Русский + Казахский)

```
Реализуй мультиязычность на публичном фронте.

=== Frontend ===
1. Установи next-intl: pnpm add next-intl

2. Структура:
   src/i18n/
     messages/ru.json -- русский (default)
     messages/kz.json -- казахский
     request.ts
   src/app/[locale]/layout.tsx
   src/app/[locale]/page.tsx
   middleware.ts -- locale detection (Accept-Language / cookie)

3. Ключи для перевода:
   - common: navigation, buttons, footer
   - catalog: filters, categories, empty states
   - event: details, countdown, ticket types
   - checkout: steps, payment methods, order summary
   - my: tickets, orders, QR

4. Locale switcher в Header (RU / KZ)
5. URL: /ru/events/..., /kz/events/...
6. SEO: hreflang tags, localized metadata

=== Backend ===
- Событие: title_kz, description_kz (nullable) в events table
- GET /events/public: Accept-Language header -> вернуть соответствующий язык

=== Проверки ===
1. pnpm build — 0 ошибок
2. Переключить на KZ -> весь UI на казахском
3. SEO: hreflang tags в View Source
4. URL /kz/events/slug -> казахская версия
```

---

### Сессия 38 -- Image Upload (S3/MinIO)

```
Реализуй загрузку изображений для мероприятий.

=== Backend ===
1. Установи: pnpm add @aws-sdk/client-s3 @aws-sdk/s3-request-presigner multer
2. pnpm add -D @types/multer

3. UploadService:
   - generatePresignedUrl(key, contentType): { uploadUrl, publicUrl }
   - Или direct upload: POST /upload с multer
   - Bucket: events/ prefix, max 5MB, jpeg/png/webp
   - Resize: sharp -> 1200x630 (og:image), 400x300 (card), 100x100 (thumb)

4. ENV: S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY, S3_REGION, S3_PUBLIC_URL

5. Endpoints:
   - POST /upload/image -- JWT protected, multipart/form-data
   - Response: { url, thumbnailUrl, ogImageUrl }

6. Обнови EventsController:
   - imageUrl, thumbnailUrl, ogImageUrl в create/update DTO

=== Admin Dashboard ===
- ImageUploader компонент: drag-and-drop, preview, crop (react-easy-crop)
- На форме создания ивента: «Загрузить баннер»
- Показывать preview после загрузки

=== Проверки ===
1. pnpm build — 0 ошибок
2. Загрузить изображение через admin -> появляется в карточке ивента
3. Изображение доступно по publicUrl
4. OG image корректно отображается при шаринге ссылки
```

---

### Сессия 39 -- Monitoring / APM (Sentry + Prometheus)

```
Настрой мониторинг и error tracking для production.

=== Backend ===
1. Sentry:
   - pnpm add @sentry/nestjs @sentry/profiling-node
   - Инициализация в main.ts: Sentry.init({ dsn, tracesSampleRate: 0.1 })
   - SentryGlobalFilter: перехват всех unhandled exceptions
   - Performance: автоматический tracing для HTTP requests и DB queries

2. Prometheus metrics:
   - pnpm add prom-client
   - GET /metrics -- endpoint для Prometheus scrape
   - Метрики:
     - http_requests_total (method, path, status)
     - http_request_duration_seconds (histogram)
     - verify_requests_total (result: valid/invalid)
     - orders_created_total (payment_method)
     - mint_duration_seconds (histogram)
     - active_websocket_connections (gauge)

3. Health check расширенный:
   - GET /health -> { db: ok, redis: ok, solana_rpc: ok, uptime }

=== Frontend ===
- @sentry/nextjs: error boundary + performance monitoring
- Web Vitals: report CLS, LCP, FID to analytics

=== Docker Compose (для dev) ===
- Prometheus container + prometheus.yml (scrape backend /metrics)
- Grafana container + dashboard JSON (HTTP, verify, orders)

=== Проверки ===
1. pnpm build — 0 ошибок
2. GET /metrics -> текстовый ответ с метриками
3. Создать ошибку -> появляется в Sentry
4. Grafana dashboard показывает графики (если запущен docker-compose)
```

---

### Сессия 40 -- Fulltext Search

```
Реализуй полнотекстовый поиск мероприятий.

=== Backend ===
1. PostgreSQL tsvector + GIN index:
   - Migration: добавить поле search_vector tsvector в events
   - Trigger: автообновление search_vector при INSERT/UPDATE
     search_vector = to_tsvector('russian', coalesce(title,'') || ' ' || coalesce(description,'') || ' ' || coalesce(city,'') || ' ' || coalesce(category,''))
   - CREATE INDEX idx_events_search ON events USING GIN(search_vector)

2. EventsService.search(query, filters):
   - plainto_tsquery('russian', query) @@ search_vector
   - ts_rank для сортировки по релевантности
   - Fallback: ILIKE '%query%' если tsquery пустой
   - Подсветка: ts_headline()

3. GET /events/public?search=концерт алматы:
   - Использовать search_vector
   - Вернуть: events + highlight snippets

=== Frontend ===
- SearchBar в Header: debounce 300ms, minimum 2 символа
- /search?q=xxx -- страница результатов
- Instant suggestions (dropdown при вводе, top 5 результатов)
- Empty state: «Ничего не найдено по запросу "xxx"»

=== Проверки ===
1. pnpm build — 0 ошибок
2. Поиск «концерт» -> найти ивенты с этим словом в title/description
3. Поиск на казахском -> работает
4. Поиск несуществующего -> empty state
5. Performance: search < 50ms на 10k events
```

