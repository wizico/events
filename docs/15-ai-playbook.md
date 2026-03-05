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

### Сессия 1 — Инициализация Backend

```
/init-backend
```

**Что получите:** NestJS проект, Prisma schema (10 таблиц), SolanaConnectionService, .env, первая миграция.

**Проверка:** `cd backend && pnpm build` должен пройти без ошибок.

---

### Сессия 2 — Auth Module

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

### Сессия 3 — Events Module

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

### Сессия 4 — Tickets Module (Mint + QR)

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

### Сессия 5 — Verify Module (критический!)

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

### Сессия 6 — WebSocket + Audit Log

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

### Сессия 7 — Инициализация Dashboard

```
/init-dashboard
```

**Что получите:** Next.js проект, wallet adapter, design tokens из doc 13, page structure.

---

### Сессия 8 — Dashboard Pages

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

### Сессия 9 — Live Dashboard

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

### Сессия 10 — Инициализация Scanner

```
/init-scanner
```

---

### Сессия 10.5 — Email/Password Auth + Ролевая модель (backend + admin + scanner)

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

### Сессия 11 — Scanner Screens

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

### Сессия 12 — Offline Mode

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

### Сессия 13 — Attendee Wallet PWA

```
Создай Attendee Wallet (PWA) в attendee-wallet/.

По docs/06-user-flows.md §Flow B и docs/13-design-system.md §Flow B:
1. React + Vite + TypeScript
2. Auto-login по auth_token из URL (ссылка из SMS/email)
3. Страница: мой билет
   - TicketCard с QR (auto-refresh каждые 5 мин)
   - Event name, date, venue
   - Ticket type + seat
   - On-chain verification badge
   - Обратный отсчёт до refresh
4. Кнопка "Продать" → форма с ценой (для post-grant marketplace)
5. Кнопка "Экспорт" → скачать QR как PNG

PWA manifest для "Add to Home Screen".
Design tokens из docs/13-design-system.md.
CSS Modules, dark mode default.

Запусти, открой в мобильном браузере, проверь.
```

---

## Фаза 3: Integration + Deploy (Сессии 14-15)

### Сессия 14 — E2E Tests

```
Напиши E2E тесты для полного цикла:

1. Организатор:
   - Логин через wallet → создать ивент → создать ticket type → активировать
   
2. Минт:
   - Заминтить билет → получатель получает email со ссылкой

3. Верификация:
   - Получить QR → POST /verify → статус "used"
   - Повторный verify → 409 "already used"
   
4. Live Dashboard:
   - WebSocket подключение → scan event приходит

Используй Jest supertest для API.
Запусти все тесты, покажи результат.
```

---

### Сессия 15 — Deployment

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

### Сессия 16 — Payment Orchestrator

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

### Сессия 17 — Payment Gateways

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

### Сессия 18 — Public Purchase Page

```
Создай публичную страницу покупки билета.

По docs/13-design-system.md §Flow D:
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

### Сессия 19 — Marketplace (вторичный рынок)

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
- Кнопка "Продать" в Attendee Wallet

Тесты: list, buy, price ceiling enforcement, royalty calculation.
```

---

### Сессия 20 — Queue Minting + Performance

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

## Ожидаемые сроки

| Фаза | Сессий | Реальных дней | Результат |
|------|--------|--------------|-----------|
| Backend Core | 6 | 2-3 дня | Работающий API с verify |
| Dashboard | 3 | 1-2 дня | Панель организатора |
| Scanner | 3 | 1-2 дня | Мобильный сканер |
| Wallet + Tests | 2 | 1 день | PWA + E2E |
| Deploy | 1 | 0.5 дня | Docker + CI/CD |
| **Итого MVP** | **15** | **~7 дней** | **Полный kit для гранта** |
| Payments | 5 | 2-3 дня | 4 gateway + marketplace |
| **Итого Full** | **21** | **~10 дней** | **Production-ready продукт** |
