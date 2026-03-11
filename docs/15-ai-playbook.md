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

### Сессия 13 -- Attendee Wallet PWA --> `merged` -- перенесено в frontend/ `/my/*` (см. С.30)

```
ПРОМТ УСТАРЕЛ. Функционал attendee-wallet перенесен в frontend/ (роуты /my/*).
См. Сессию 30 -- Личный кабинет (/my/*).
```

---


---

## Очередь выполнения неотработанных промтов

> Промты распределены по **волнам** (Waves) — каждая следующая волна опирается только на уже реализованные модули.
> Внутри волны — строгий порядок по зависимостям.

**Карта зависимостей:**

```
  MVP Done (S.1-11)
       │
       ├── Wave A: Backend Data Layer
       │     A1 (Image Upload) ──┐
       │     A2 (Public API)  ───┤── Wave C: Frontend
       │     A3 (Venues BE)  ────┤
       │     A4 (Orders+Seat) ───┘
       │
       ├── Wave B: Payments
       │     B1 (Orchestrator) → B2 (Gateways) → B3 (Service Fee) → B4 (Queue)
       │
       ├── Wave C: Frontend Public
       │     C1 (Init) → C2 (Catalog) → C3 (Purchase) → C4 (My) → C5 (Seatmap) → C6 (Polish)
       │
       ├── Wave D: Platform Features
       │     D1 (Onboarding) → D2 (Refunds) → D2b (Admin Orders) → D3 (Emails) → D4 (Settlement) → D5 (Analytics)
       │
       └── Wave E: Infrastructure + Quality
             E1 (i18n) → E2 (Search) → E3 (Monitoring) → E4 (E2E) → E5 (Deploy) → E6 (Offline) → E7 (Marketplace) → E8 (GitHub)
```

---

## Wave A: Backend Data Layer

> Подготовка данных и API, необходимых до начала работы над фронтендом.

### A1 — Image Upload (S3/MinIO) ✅ `отработана`

```
Реализуй загрузку изображений для мероприятий.

=== Зависимости ===
Требует: backend core (S.1-6), auth (S.10.5). Не зависит от payments.

=== Контекст ===
Прочитай docs/02-architecture.md §Infrastructure — storage.
Прочитай docs/04-api-reference.md §Upload Endpoints.

=== 1. Backend: Установка ===

cd backend
pnpm add @aws-sdk/client-s3 @aws-sdk/s3-request-presigner multer sharp
pnpm add -D @types/multer @types/sharp

=== 2. UploadModule ===

UploadService:
  - uploadImage(file, prefix): UploadResult
  - Resize (sharp): 1200x630 (og:image), 400x300 (card), 100x100 (thumb)
  - Конвертировать в webp (quality: 80)
  - Upload в S3-compatible storage: events/ prefix
  - Ограничения: max 5MB, mimeType in [image/jpeg, image/png, image/webp]
  - UploadResult: { url, thumbnailUrl, ogImageUrl }

UploadController:
  - POST /upload/image — JWT protected, @Roles('organizer', 'admin')
  - multer: single file upload, max 5MB
  - Response: { url, thumbnailUrl, ogImageUrl }

ENV (добавить в .env.example):
  S3_ENDPOINT=http://localhost:9000
  S3_BUCKET=ticketing-uploads
  S3_ACCESS_KEY=minioadmin
  S3_SECRET_KEY=minioadmin
  S3_REGION=us-east-1
  S3_PUBLIC_URL=http://localhost:9000/ticketing-uploads

=== 3. Обновление Events ===

Добавь в Event: imageUrl, thumbnailUrl, ogImageUrl (String, nullable).
Migration: npx prisma migrate dev --name add_event_images

=== 4. Admin: ImageUploader компонент ===

Drag-and-drop zone с preview, валидация формата и размера.
Интегрируй в форму создания/редактирования ивента.

=== 5. Docker: MinIO для dev ===
Добавь MinIO service в docker-compose.yml: minio:9000 (API), 9001 (Console).

=== Проверки ===
1. Backend: pnpm build — 0 ошибок
2. curl -F "file=@banner.jpg" -H "Authorization: Bearer $TOKEN" localhost:9000/api/v1/upload/image → URL в response
3. Файл >5MB → 400 | .pdf → 400
4. Admin: drag-and-drop → preview отображается
5. Создать ивент с баннером → карточка показывает изображение
```

---

### A2 — Public Events API + Slug ✅ `отработана`

```
Добавь публичные endpoints для каталога мероприятий.

=== Зависимости ===
Требует: events module (S.3), image upload (A1).

=== Контекст ===
Прочитай docs/04-api-reference.md §Public Endpoints.
Прочитай docs/17-frontend-primary-market.md §Data Fetching.

=== 1. Prisma: новые поля events ===

Добавь: slug (String? @unique), category (String?), city (String?), address (String?), isFeatured (Boolean @default(false)).
Migration: npx prisma migrate dev --name add_public_event_fields

=== 2. Slugify ===

pnpm add slugify
generateSlug(title): transliterate кириллицу → lowercase → дефисы + 6-char nanoid суффикс.
Вызывать при создании ивента в EventsService.create().

=== 3. Публичные endpoints (БЕЗ JWT) ===

GET /events/public — каталог
  - Query: category?, city?, search?, page=1, limit=12, sort=date
  - Фильтр: status='active', start_at > NOW()
  - Response: { data: PublicEventDto[], total, page, totalPages }
  - Cache-Control: s-maxage=10, stale-while-revalidate=30

GET /events/public/featured — isFeatured=true, limit 5

GET /events/public/:slug — детали с ticketTypes и organizer.displayName
  - Cache-Control: s-maxage=5

=== 4. DTO ===

PublicEventDto: id, title, slug, category, city, thumbnailUrl, startAt, endAt, venueName, minPrice, totalTickets, soldTickets.
PublicEventDetailDto: + description, address, organizer, ticketTypes[], ogImageUrl.

=== 5. Seed ===
Обнови prisma/seed.ts: создать 3-5 тестовых ивентов с slug, category, city, imageUrl.

=== Проверки ===
1. pnpm build — 0 ошибок
2. curl /events/public → JSON массив
3. curl /events/public/koncert-slug → детали с ticket types
4. curl /events/public?category=concert → фильтр работает
5. Несуществующий slug → 404
6. JWT endpoints не затронуты
```

---

### A3 — Venue Module Backend + Migration ✅ `отработана`

```
Создай модуль venues в backend.

=== Зависимости ===
Требует: events module (S.3), Redis.

=== Контекст ===
Прочитай docs/03-data-model.md §venues, §venue_seats, §event_seats.
Прочитай docs/04-api-reference.md §Venue Endpoints.
Прочитай docs/17-frontend-primary-market.md §Venue Hall Builder.

=== 1. Prisma Schema ===

3 новые модели:
  Venue: id, organizerId (FK), name, layout (Json), totalSeats, width, height, backgroundUrl, isTemplate
  VenueSeat: id, venueId (FK, cascade), sectionId, rowLabel, seatLabel, seatIndex, x (Float), y (Float), priceOverride (Decimal?), isDisabled
    @@unique([venueId, sectionId, rowLabel, seatLabel])
  EventSeat: id, eventId (FK), venueSeatId (FK), status ('available'|'locked'|'sold'), lockedBy, lockedUntil, ticketId (@unique)
    @@unique([eventId, venueSeatId])

Добавь в Event: venueId (String?, references Venue).
Migration: npx prisma migrate dev --name add_venues_and_event_seats

=== 2. VenuesService ===

  create(organizerId, dto) — сохранить venue + bulk insert venue_seats из layout JSON + totalSeats
  update(id, dto) — только если нет active events (ConflictException)
  getLayout(id) — публичный
  getAvailability(venueId, eventId) — Map<seatId, status>, NO CACHE
  lockSeat(venueId, eventId, seatId, sessionId):
    - Redis SET seat:{eventId}:{seatId} NX EX 600
    - Если null → ConflictException "Место занято"
    - DB UPDATE + WS broadcast seat_locked
  unlockSeat(venueId, eventId, seatId, sessionId) — проверить lockedBy === sessionId
  unlockExpiredSeats() — WHERE locked AND lockedUntil < NOW() → batch update + Redis DEL + WS

=== 3. VenuesController ===

  POST   /admin/venues           — @Roles('organizer', 'admin')
  PUT    /admin/venues/:id       — ownership check
  GET    /venues/:id/layout      — public, Cache-Control: max-age=300
  GET    /venues/:id/seats/availability?eventId= — public, no-cache
  POST   /venues/:id/seats/lock  — public, { eventId, seatId, sessionId }
  POST   /venues/:id/seats/unlock — public

=== 4. SeatsGateway (WebSocket) ===
  @WebSocketGateway({ path: '/seats-live' })
  Room: 'venue:{venueId}:event:{eventId}'
  Events: seat_locked, seat_unlocked, seat_sold, batch_update

=== 5. Cron: unlockExpiredSeats ===
  @Cron('*/30 * * * * *')

=== Тесты ===
  - create → seats denormalized
  - lockSeat success + lockSeat conflict (409)
  - unlockExpiredSeats → available
  - Concurrent lock (2 requests → 1 wins)

=== Проверки ===
1. pnpm build + pnpm test — 0 ошибок
2. Migration applied
3. POST /admin/venues → venue_seats created
4. lockSeat → unlockSeat → status correct
```

---

### A4 — Orders + Seatmap + Idempotency ✅ `отработана`

```
Обнови модуль orders для поддержки seatmap и idempotency.

=== Зависимости ===
Требует: venues module (A3).

=== Контекст ===
Прочитай docs/04-api-reference.md §Purchase Endpoints (seatId + Idempotency-Key).
Прочитай docs/12-payments-and-marketplace.md §Order Lifecycle.

=== 1. Prisma ===
Добавь в Order: seatId (String?, FK EventSeat), idempotencyKey (String? @unique).
Migration: npx prisma migrate dev --name add_order_seat_and_idempotency

=== 2. OrdersService ===

createOrder(dto):
  - idempotencyKey существует → вернуть существующий order
  - seatId → проверить event_seats.status==='locked', lockedBy===sessionId
  - event.venueId !== null && !seatId → BadRequestException

expireOrders() cron (каждую минуту):
  В транзакции: status='expired', minted_count -= quantity
  Если seatId: event_seats.status='available' + Redis DEL + WS broadcast

=== Проверки ===
1. pnpm build + pnpm test — 0 ошибок
2. Два POST с одним idempotencyKey → один order
3. Expire → место разблокировано
4. Event с venue без seatId → 400
```

---

## Wave B: Payments (доделка scaffold)

> Payment модули заскаффолдены. Нужно реализовать бизнес-логику.

### B1 — Payment Orchestrator (доделка) ✅ `отработана`

```
Доделай PaymentOrchestratorService. Модуль payments/ уже заскаффолден.

=== Зависимости ===
Требует: events (S.3), tickets (S.4). Scaffold уже создан.

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Payment Orchestrator.
Прочитай docs/11-performance.md §Webhook Idempotency.

=== Текущее состояние ===
Проверь что есть: ls backend/src/payments/. Реализуй TODO в service.

=== 1. Strategy Pattern ===

interface PaymentGateway {
  name: string;
  createPayment(order, amount): Promise<PaymentData>;
  verifyPayment(paymentId): Promise<PaymentResult>;
  refundPayment(paymentId, amount): Promise<RefundResult>;
}

=== 2. PaymentOrchestratorService ===

processPayment(orderId, method): resolve gateway → createPayment → save paymentData → return
handleWebhook(method, payload, signature): verify sig → Redis idempotency (SET NX EX 86400) → verifyPayment → update order → trigger mint

=== 3. Purchase Endpoint ===

POST /events/:eventId/purchase (public, no JWT):
  Body: { ticketTypeId, quantity, email, phone?, paymentMethod, seatId?, idempotencyKey }
  Rate limit: 60 req/min per IP
  Response: { orderId, paymentData }

GET /orders/:orderId (public): status, details

=== 4. Order Lifecycle ===
pending → processing → paid → minting → completed (or expired/failed)
Atomic slot reserve: minted_count += quantity в транзакции.

=== 5. Cron: expireOrders ===
Каждую минуту: pending/processing + older than 15min → expired.

=== Тесты ===
createOrder → pending | expireOrder → expired | idempotency | sold out → 409

=== Проверки ===
1. pnpm build — 0 ошибок
2. POST /events/:id/purchase → orderId
3. GET /orders/:id → status pending
4. Expired order → minted_count decreased
```

---

### B2 — Payment Gateways (доделка) ✅ `отработана`

```
Реализуй 4 payment gateway.

=== Зависимости ===
Требует: Payment Orchestrator (B1).

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Payment Gateways.

=== Gateways ===

1. SolPayService: createPayment → { treasuryAddress, amount, reference }; verifyPayment → check TX on-chain
   ENV: SOL_TREASURY_ADDRESS, SOL_RPC_URL

2. KaspiPayService: createPayment → POST Kaspi API → QR URL; webhook → SHA256 HMAC verify
   ENV: KASPI_MERCHANT_ID, KASPI_API_KEY, KASPI_WEBHOOK_SECRET

3. StripePayService: createPayment → stripe.paymentIntents.create() → clientSecret; webhook → constructEvent()
   pnpm add stripe
   ENV: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PUBLISHABLE_KEY

4. CloudPaymentsService: createPayment → POST /payments/charge; webhook → HMAC verify
   ENV: CP_PUBLIC_ID, CP_API_SECRET

=== Webhook Controller ===

POST /webhooks/stripe | /webhooks/kaspi | /webhooks/cloudpayments
Без JWT, raw body для signature verification.

=== Тесты ===
Mock external APIs: createPayment → PaymentData | webhook valid sig → updated | invalid sig → 401 | duplicate → skip

=== Проверки ===
1. pnpm build + pnpm test
2. POST /purchase { method: 'stripe' } → clientSecret
3. Stripe CLI: stripe listen --forward-to localhost:9000/api/v1/webhooks/stripe
```

---

### B3 — Service Fee + Price Calculation ✅ `отработана`

```
Реализуй расчет сервисного сбора.

=== Зависимости ===
Требует: B1, B2.

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Монетизация.

=== 1. PricingService ===

calculatePrice(ticketPrice, paymentMethod): PriceBreakdown
  PriceBreakdown: { ticketPrice, serviceFee, paymentFee, total }
  Ставки (ENV): SERVICE_FEE=5%, Stripe 2.9%+30c, Kaspi 1.5%, SOL 0%, CP 2.5%
  Округление: Math.ceil()

=== 2. Prisma ===
Добавь в Order: serviceFee, paymentFee, totalAmount (Decimal 12,2).
Migration: npx prisma migrate dev --name add_order_fees

=== 3. Интеграция ===
OrdersService.createOrder() → PricingService.calculatePrice() → сохранить в order.
OrderResponseDto: включить priceBreakdown.

=== Тесты ===
5000₸ + Kaspi: fee=250, pfee=75, total=5325
5000₸ + SOL: fee=250, pfee=0, total=5250
0₸: all fees = 0

=== Проверки ===
1. pnpm build + pnpm test
2. POST /purchase → priceBreakdown в response
3. Бесплатный билет → total=0
```

---

### B4 — Queue Minting + Performance ✅ `отработана`

```
Оптимизируй для production performance.

=== Зависимости ===
Требует: B1, B2.

=== Контекст ===
Прочитай docs/11-performance.md.

=== 1. BullMQ Queue Minting ===

pnpm add @nestjs/bullmq bullmq

MintQueueService: addMintJob(orderId) → queue 'mint', 3 retry (1s/5s/30s), timeout 60s
MintProcessor: process → TicketsService.mintNft(); success → completed + email; failure → failed + notify
Concurrency: 3. ENV: MINT_QUEUE_CONCURRENCY=3

=== 2. Async Scan Logs ===
ScanLogBufferService: in-memory buffer, flush bulk INSERT каждые 100ms.
VerifyService: replace create() → addToBuffer().

=== 3. Optimistic Locking ===
UPDATE tickets SET status='used' WHERE id=$1 AND status='active' RETURNING *
Пустой RETURNING → ConflictException.

=== 4. Redis Ticket Cache ===
TicketCacheService: cache-aside (GET → miss → DB → SET TTL 60s), invalidate after verify.

=== 5. k6 Load Test ===
backend/k6/verify-load.js: /verify 10k RPS p99<50ms
backend/k6/purchase-load.js: /purchase 1k RPS

=== Проверки ===
1. pnpm build
2. Order paid → mint job → completed
3. Mint failure → 3 retry → failed
4. 100 verify requests → scan logs flushed
```

---

## Wave C: Frontend Public

> Публичное Next.js-приложение. Требует Wave A (API готов) + Wave B (payments готовы).

### C1 — Инициализация Frontend ✅ `отработана`

```
Создай публичный Next.js frontend для покупки билетов.

=== Зависимости ===
Требует: Public API (A2) для получения данных. Backend должен быть запущен.

=== Контекст ===
Прочитай docs/17-frontend-primary-market.md §Architecture.
Прочитай docs/13-design-system.md §Design Tokens, §Typography.

=== Инициализация ===

cd crypto-ticketing
npx -y create-next-app@latest ./frontend --typescript --app --src-dir --no-tailwind --eslint --import-alias "@/*"
cd frontend && pnpm add qrcode react-hook-form zod @hookform/resolvers

=== Структура ===

  src/app/layout.tsx           — Root layout (Inter via next/font, CSS Variables, dark mode)
  src/app/page.tsx             — Афиша (ISR, revalidate: 60)
  src/app/events/[slug]/page.tsx — Страница мероприятия (SSR dynamic)
  src/app/not-found.tsx        — Custom 404
  src/app/error.tsx            — Global error boundary
  src/styles/globals.css       — CSS Variables из docs/13-design-system.md §Design Tokens
  src/lib/api.ts               — fetch-обёртка (NEXT_PUBLIC_API_URL)
  src/lib/types.ts             — TypeScript interfaces из docs/17-frontend-primary-market.md
  src/lib/config.ts            — ENV variables
  src/lib/formatters.ts        — formatPrice(), formatDate(), truncateAddress()

=== UI компоненты ===

По docs/13-design-system.md:
  src/components/ui/Button.tsx     — variants: primary, secondary, ghost, danger
  src/components/ui/Badge.tsx      — status badges
  src/components/ui/Skeleton.tsx   — loading skeleton
  src/components/ui/Spinner.tsx    — loading spinner
  src/components/layout/Header.tsx — логотип + поиск + навигация
  src/components/layout/Footer.tsx — ссылки, копирайт

Dark mode по умолчанию. Шрифт Inter. Responsive.
ENV: NEXT_PUBLIC_API_URL=http://localhost:9000/api/v1
Порт: 3001 (не 3000 — занят admin).

=== Проверки ===
1. pnpm build — 0 ошибок
2. pnpm dev — http://localhost:3001
3. Тёмный фон, Inter, Header + Footer отображаются
```

---

### C2 — Афиша + Страница мероприятия ✅ `отработана`

```
Создай публичные страницы каталога.

=== Зависимости ===
Требует: Frontend init (C1), Public API (A2).

=== Контекст ===
Прочитай docs/17-frontend-primary-market.md §Детальное описание страниц.

=== 1. Афиша (/) ===

Server Component, ISR revalidate: 60. Данные: GET /events/public.
  - Hero-баннер: featured событие (GET /events/public/featured) с CTA
  - CategoryFilter (client): [Все, Концерты, Спорт, Выставки, Образование]
  - EventGrid: 4 desktop / 2 tablet / 1 mobile
  - EventCard: изображение, название, дата, venue, minPrice, CTA
  - Пагинация: «Показать ещё»

=== 2. Страница мероприятия (/events/[slug]) ===

SSR dynamic. Данные: GET /events/public/:slug.
  - EventHero: баннер
  - EventDetails: название, дата, время, место, описание
  - EventCountdown (client): обратный отсчёт
  - TicketTypeSelector: карточки типов (цена ₸/SOL, остаток, прогресс)
  - OrganizerInfo: имя организатора
  - CTA «Купить» → /events/[slug]/purchase?type={typeId}

=== 3. SEO ===

generateMetadata() для обеих страниц.
JSON-LD (schema.org/Event) на странице мероприятия.
sitemap.ts — динамический xml.
robots.ts — разрешить /, запретить /orders/.

=== Проверки ===
1. pnpm build — 0 ошибок
2. Тестовый ивент (через admin) → виден на афише
3. Страница ивента → SEO meta tags в View Source
4. Responsive: 375px, 768px, 1280px
```

---

### C3 — Purchase Flow ✅ `отработана`

```
Реализуй checkout flow — покупка билета.

=== Зависимости ===
Требует: Frontend (C2), Payment Orchestrator (B1), Payment Gateways (B2), Service Fee (B3).

=== Контекст ===
Прочитай docs/17-frontend-primary-market.md §Checkout.
Прочитай docs/12-payments-and-marketplace.md §Primary Sale.

=== 1. Checkout (/events/[slug]/purchase) ===

CheckoutForm (client) — state machine:
  idle → validating → creating → awaiting_payment → paid → minting → completed

  Шаг 1: Выбор билета (тип, количество 1-5, место)
  Шаг 2: Email* + телефон (React Hook Form + Zod)
  Шаг 3: Способ оплаты (Kaspi QR / Stripe / SOL)
  Шаг 4: OrderSummary (breakdown: билет, сервисный сбор, итого) + CountdownTimer 15 мин

=== 2. Оплата ===

POST /events/:eventId/purchase → orderId + paymentData
  kaspi: QR image → polling GET /orders/:orderId
  stripe: Elements с clientSecret → polling
  sol: Phantom sendTransaction → confirm → polling
OrderStatusPoller: каждые 3 сек, при completed → /orders/:orderId/success

=== 3. Статус (/orders/[orderId]) ===
Progress-bar: создан → оплата → подтверждение → минт → готово
Таймер, кнопка Отменить.

=== 4. Success (/orders/[orderId]/success) ===
«Билет оплачен!», детали, CTA: «Открыть билет», «Скачать QR», «К афише».

=== 5. Безопасность ===
reCAPTCHA v3 / Turnstile на /purchase. CORS: только NEXT_PUBLIC_BASE_URL.

=== Проверки ===
1. pnpm build — 0 ошибок
2. Полный flow: Афиша → Ивент → Купить → Kaspi → Статус → Success
3. Expired order (15 мин)
4. Mobile 375px
```

---

### C4 — Личный кабинет (/my/*) ✅ `отработана`

```
Реализуй личный кабинет (замена attendee-wallet/).

=== Зависимости ===
Требует: Frontend init (C1). Backend WalletService уже реализован.

=== Контекст ===
Прочитай docs/17-frontend-primary-market.md §Page Map — роуты /my/*.
Прочитай docs/04-api-reference.md §Wallet Endpoints.

=== Страницы ===

/my/tickets — список билетов (активные/прошедшие/отменённые)
/my/tickets/[ticketId] — карточка билета + динамический QR (refresh каждые 4 мин)
/my/orders — история заказов

=== Auth ===
Вход по authToken из email-ссылки (?token=xxx).
middleware.ts: защита /my/* (редирект без токена).

=== API ===
GET /wallet/ticket/:ticketId (WalletService.getTicket — уже есть)
GET /wallet/ticket/:ticketId/qr (WalletService.generateQr — уже есть)

=== QR ===
qrcode библиотека, auto-refresh за 60 сек до истечения, full-screen mode.

=== Проверки ===
1. pnpm build — 0 ошибок
2. /my/tickets без токена → редирект
3. /my/tickets?token=xxx → список
4. QR обновляется каждые 4 мин
5. Mobile: QR читается сканером
```

---

### C5 — Venue Seatmap (admin + frontend) ✅ `отработана`

```
Реализуй конструктор залов (admin) и интерактивную карту мест (frontend).

=== Зависимости ===
Требует: Venue Backend (A3), Frontend (C2).

=== Контекст ===
Прочитай docs/17-frontend-primary-market.md §Venue Hall Builder.

=== 1. Admin: SeatmapBuilder ===

/venues/new, /venues/:id/edit

SeatmapBuilder (client):
  - SVG viewBox с drag & drop секций
  - Toolbar: + Секция, + Ряд, Undo/Redo, Фон
  - Properties Panel: тип (seated/standing), ticket_type, ряды/места, кривизна, цвет
  - Save: JSON layout → POST/PUT /admin/venues → денормализовать в venue_seats

=== 2. Frontend: SeatmapViewer ===

src/components/seatmap/:
  SeatmapViewer.tsx — SVG рендер, pinch-zoom + pan
  SeatNode.tsx — место (цвет: available/locked/sold/selected)
  SeatLegend.tsx, SeatTooltip.tsx, ZoomPanControls.tsx, MiniMap.tsx (>1000 мест)

На /events/[slug]: если event.venueLayout → SeatmapViewer вместо TicketTypeSelector.
Клик → выделить → sticky CTA → POST /seats/lock → checkout с seatId.

WebSocket: venue:{id}:seats → real-time обновления.

Performance: viewport culling, lazy-load секций, debounce touch (60fps).

=== 3. Checkout интеграция ===
seatId → OrderSummary «Ряд X, Место Y». POST /purchase body: { seatId }.

=== Проверки ===
1. Admin + Frontend: pnpm build — 0 ошибок
2. Создать зал (3 секции, 100 мест) → сохранить
3. Привязать к ивенту → seatmap на странице
4. Выбрать место → checkout → оплатить → sold
5. 2 браузера: место locked в одном → видно в другом
6. Mobile: pinch-zoom + tap на 375px
```

---

### C6 — SEO, Performance, Polish ✅ `отработана`

```
Финальная полировка frontend.

=== Зависимости ===
Требует: все C1-C5 завершены.

=== 1. SEO ===
Уникальные title/description, OG images, Twitter cards, canonical URLs.
JSON-LD: Google Rich Results Test. Sitemap, robots.txt.

=== 2. Performance ===
next/image (lazy, srcset, priority hero). Dynamic imports: payment компоненты.
Preload Inter, preconnect к API. Target: First Load JS < 100 KB.

=== 3. UX Polish ===
Skeleton loading, error/empty states, toast notifications.
Анимации: fade-in карточек, slide-up модалок.
Hover, focus states, mobile sticky CTA.

=== 4. Analytics ===
GA4: pageview, purchase, add_to_cart. GTM data layer.

=== 5. Lighthouse ===
Target: Performance > 90, SEO > 95, A11y > 90, BP > 90.

=== Проверки ===
1. pnpm build — 0 ошибок, 0 warnings
2. Lighthouse > 90 на ключевых страницах
3. Mobile 375px, JSON-LD валидация, /sitemap.xml
```

---

## Wave D: Platform Features

> Бизнес-логика платформы. Требует Waves A-C.

### D1 — Organizer Onboarding ✅ `отработана`

```
Реализуй self-service регистрацию организатора.

=== Зависимости ===
Требует: auth (S.10.5), mail (S.5.5).

=== Backend ===

POST /auth/register-organizer: { email, password, displayName, companyName, phone, city }
  Создать User (role: organizer) + Organizer. Email verification: ссылка с token.
  Пока не верифицирован → не может создавать ивенты (ForbiddenException).

POST /auth/verify-email?token=xxx: активировать, emailVerified=true.

Prisma: добавить в users: emailVerified (Boolean, false), verificationToken (String?).
Migration: npx prisma migrate dev --name add_email_verification

=== Frontend (/register) ===
Форма + «Проверьте почту». /verify-email?token=xxx → подтверждение → /login.

=== Admin ===
Login: если !emailVerified → «Подтвердите email».

=== Проверки ===
1. pnpm build — 0 ошибок
2. Зарегистрироваться → email → подтвердить → войти → создать ивент
3. Без верификации → создать ивент → 403
```

---

### D2 — Refund Flow ✅ `отработана`

```
Реализуй полный flow возвратов.

=== Зависимости ===
Требует: Payment Gateways (B2), WalletService (S.4).

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Refund.

=== Backend: RefundsService ===

refundOrder(orderId, reason):
  Проверить: completed, event не прошел.
  По payment_method → refund API (Kaspi/Stripe/SOL).
  order: payment_status='refunded', status='cancelled'. ticket: status='revoked'.
  Если seatId: event_seats='available' + Redis DEL + WS.
  minted_count -= 1.

POST /orders/:id/refund (покупатель) — refund window 72ч.
POST /admin/orders/:id/refund (admin) — без ограничений.

batchRefundByEvent(eventId): при отмене ивента. BullMQ для batch > 50.

=== Frontend ===
Кнопка «Вернуть» на /orders/:id (если в window).
Модалка → статус → «Средства возвращены».

=== Проверки ===
1. pnpm build
2. Купить → вернуть < 72ч → refunded, ticket revoked
3. Отменить ивент → все refunded
4. Refund после 72ч → 400
```

---

### D2b — Admin Orders & Payments Page ✅ `отработана`

```
Реализуй страницу управления заказами и оплатами в админ-панели.

=== Зависимости ===
Требует: Admin Dashboard (S.10), Orders Backend (A4), Payment Orchestrator (B1), Refund Flow (D2).

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Order Lifecycle.
Прочитай docs/04-api-reference.md §Order Endpoints.

=== Backend: OrdersController (admin endpoints) ===

GET /order/admin — список всех заказов (paginated)
  Query: page, limit, status?, eventId?, paymentMethod?, search? (email/orderId)
  Response: { data: Order[], total, page, limit }
  Include: event { title, slug }, items, payments (последний), buyer info
  Sort: createdAt DESC

GET /order/admin/:id — детали заказа
  Include: event, items (с ticketType, seat), payments (все), tickets, refund info
  Response: полный объект Order со всеми связями

Все admin endpoints: @UseGuards(JwtAuthGuard, RolesGuard) @Roles('admin', 'organizer').
Организатор видит только свои заказы (WHERE event.organizerId = user.organizerId).

=== Admin Frontend: /orders ===

1. Таблица заказов (Mantine Table или custom):
   - Колонки: ID (short), Мероприятие, Покупатель (email), Количество, Сумма, Способ оплаты,
     Статус заказа (badge), Статус оплаты (badge), Дата
   - Фильтры: статус (all/pending/completed/cancelled), мероприятие (select), метод оплаты
   - Поиск по email / orderId
   - Пагинация (server-side)
   - Строки кликабельны → /orders/:id

2. Детальная страница /orders/:id:
   - Карточка заказа: статус, сумма, покупатель, дата, payment method
   - Таблица items: тип билета, место, цена, ticketId
   - История платежей: externalId, статус, дата
   - Refund секция: если refunded → причина + дата; если completed → кнопка «Возврат» (admin refund)
   - Связь: ссылка на мероприятие, ссылка на билет(ы)

3. Summary карточки (на странице списка):
   - Всего заказов / Оплачено / В ожидании / Отменено / Возвращено
   - Общая выручка (completed orders)

=== Стилизация ===
Используй существующий design system админки (CSS Modules + vars).
Badge цвета: completed=green, pending=yellow, cancelled=gray, refunded=blue.

=== Проверки ===
1. Backend + Admin: pnpm build — 0 ошибок
2. Создать тестовый заказ → виден в таблице
3. Фильтр по статусу работает
4. Детальная страница: все поля отображаются
5. Admin Refund: кнопка → модалка → refunded
6. Organizer видит только свои заказы
```

---

### D3 — Email Notifications (расширенные) ✅ `отработана`

```
Расширь MailService: полный набор уведомлений.

=== Зависимости ===
Требует: D1 (organizer-welcome), D2 (refund-processed).

=== Шаблоны (HTML) ===
1. ticket-purchased.hbs — подтверждение покупки
2. event-reminder.hbs — за 24ч (дата, время, QR ссылка)
3. event-changed.hbs — изменение расписания
4. event-cancelled.hbs — отмена + возврат
5. refund-processed.hbs — возврат обработан
6. organizer-welcome.hbs — приветствие
7. settlement-paid.hbs — выплата проведена

=== Триггеры ===
Оплата → ticket-purchased. Cron 10:00 → event-reminder.
PATCH /events → event-changed. POST /events/:id/cancel → event-cancelled.
Refund → refund-processed. Register → organizer-welcome. Settlement → settlement-paid.

=== Проверки ===
1. pnpm build
2. Каждый шаблон: тест через MailService.sendMail()
3. Cron reminder: ивент на завтра → email отправлен
```

---

### D4 — Settlement Flow ✅ `отработана`

```
Реализуй расчёт и оффлайн-выплаты организаторам.

Принцип: система только рассчитывает суммы к выплате и формирует settlement-записи.
Реальный перевод денег выполняет админ/бухгалтер во внешней системе (банк, Kaspi Business и т.д.),
после чего отмечает выплату в админке.

=== Зависимости ===
Требует: Service Fee (B3), completed orders, Admin Dashboard (S.10).

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Settlement Flow.

=== Prisma ===
Settlement: id, organizerId, eventId?, grossAmount, platformFee, netAmount, currency,
  status (pending|approved|paid|failed), payoutMethod, payoutReference, note,
  periodStart, periodEnd, paidAt, createdAt, updatedAt.
Migration: npx prisma migrate dev --name add_settlements

=== SettlementsService ===
calculateSettlement(eventId): aggregate completed orders → gross, platformFee, net → create pending.
approveSettlement(id): admin подтверждает цифры → approved.
markAsPaid(id, { payoutReference, paidAt }): admin фиксирует факт оплаты → paid + email организатору.
markAsFailed(id, { reason }): выплата не прошла → failed + note.
Cron 02:00: events WHERE endDate < NOW()-3d AND no settlement → calculateSettlement.

=== Admin Endpoints ===
GET    /admin/settlements        — список (paginated, filters: status, organizerId, eventId)
GET    /admin/settlements/:id    — детали (breakdown по заказам)
POST   /admin/settlements/:id/approve    — pending → approved
POST   /admin/settlements/:id/pay        — approved → paid (body: payoutReference)
POST   /admin/settlements/:id/fail       — → failed (body: reason)

=== Admin UI: /settlements ===
Таблица: организатор, ивент, gross, fee, net, статус (badge), дата.
Фильтры: статус, период.
Действия по статусу:
  pending  → кнопка «Одобрить»
  approved → кнопка «Отметить оплаченным» → модалка с полем payoutReference
  paid     → только просмотр
  failed   → кнопка «Повторить» (→ pending)
Детальная страница: breakdown по заказам, ивент, организатор, история.

=== Email ===
При paid → settlement-paid.hbs организатору (шаблон из D3).

=== Проверки ===
1. pnpm build
2. Completed event + 3 дня → settlement auto-created (pending)
3. Admin: approve → mark paid с payoutReference
4. Admin видит settlement, фильтры работают
```

---

### D5 — Admin Analytics Dashboard ✅ `отработана`

```
Аналитика для организатора.

=== Зависимости ===
Требует: purchases, verify, settlements.

=== Backend: AnalyticsService ===

GET /analytics/events/:id/sales: воронка, продажи по дням, revenue, по типам, по оплатам.
GET /analytics/events/:id/attendance: входы по времени (heatmap 15мин), по гейтам, invalid.
GET /analytics/organizer/summary: totals + trending.

=== Admin: /events/[id]/analytics ===
Карточки (продано, revenue, конверсия, средний чек).
Графики: продажи по дням (line), воронка (funnel), heatmap входов.
Таблица по типам билетов. Export CSV.

Библиотека: Recharts или Chart.js (devDep).

=== Проверки ===
1. pnpm build
2. Ивент с продажами → графики отображаются
3. CSV скачивается с корректными данными
```

---

## Wave E: Infrastructure + Quality

> Финальный слой: i18n, поиск, мониторинг, тесты, деплой, post-MVP.

### E1 — i18n (RU + KZ + EN) ✅ `отработана`

```
Мультиязычность на публичном фронте.

=== Зависимости ===
Требует: все C-страницы завершены.

=== Frontend ===
pnpm add next-intl

src/i18n/messages/{ru,kz,en}.json
src/app/[locale]/layout.tsx, page.tsx
middleware.ts: locale detection (Accept-Language / cookie)

Ключи: common, catalog, event, checkout, my.
Locale switcher (RU / KZ / EN). URL: /ru/..., /kz/..., /en/...
SEO: hreflang tags, localized metadata.

=== Backend ===
events: title_kz, description_kz, title_en, description_en (nullable). Accept-Language → соответствующий язык.

=== Проверки ===
1. pnpm build
2. /kz/events/slug → казахская версия
3. /en/events/slug → английская версия
4. hreflang в View Source
```

---

### E2 — Fulltext Search

```
Полнотекстовый поиск мероприятий.

=== Зависимости ===
Требует: Public Events API (A2).

=== Backend ===
PostgreSQL tsvector + GIN index.
Migration: search_vector tsvector + trigger автообновления + GIN index.
EventsService.search(query): plainto_tsquery('russian') + ts_rank + fallback ILIKE.
GET /events/public?search=концерт → search_vector + highlight snippets.

=== Frontend ===
SearchBar: debounce 300ms, min 2 символа.
/search?q=xxx, instant suggestions (top 5), empty state.

=== Проверки ===
1. pnpm build
2. «концерт» → найдено
3. Казахский → работает
4. Performance: < 50ms на 10k events
```

---

### E3 — Monitoring / APM

```
Мониторинг и error tracking.

=== Backend ===
pnpm add @sentry/nestjs @sentry/profiling-node prom-client

Sentry: init в main.ts, SentryGlobalFilter, tracing.
Prometheus: GET /metrics — http_requests_total, duration, verify_requests_total, orders_created_total, mint_duration, ws_connections.
Health: GET /health → { db, redis, solana_rpc, uptime }.

=== Frontend ===
@sentry/nextjs: error boundary + performance. Web Vitals → analytics.

=== Docker Compose ===
Prometheus + prometheus.yml + Grafana + dashboard JSON.

=== Проверки ===
1. pnpm build
2. GET /metrics → текст с метриками
3. Ошибка → Sentry
4. Grafana dashboard (если docker-compose)
```

---

### E4 — E2E Tests

```
E2E тесты полного цикла перед deploy.

=== Зависимости ===
Требует: все A-D модули.

=== Тесты (Jest + supertest) ===

1. Организатор: email login → создать ивент → ticket type → активировать
2. Покупка: POST /purchase → оплата → order completed
3. Минт: MintQueueService → NFT создан → email отправлен
4. Верификация: QR → POST /verify → used. Повторный → 409.
5. Live Dashboard: WS подключение → scan event приходит
6. Refund: POST /orders/:id/refund → refunded
7. Settlement: completed event + 3d → settlement created

=== Проверки ===
1. pnpm test:e2e — все зелёные
2. Coverage report
```

---

### E5 — Deployment

```
Деплой по docs/07-deployment.md.

=== 1. Docker Compose (dev) ===
PostgreSQL 16, Redis 7, MinIO, Backend.

=== 2. Production ===
Backend → Dockerfile + Render/Fly.io. Frontend → Vercel. Admin → Vercel.
DB → Neon. RPC → Helius. Redis → Upstash.

=== 3. CI/CD ===
GitHub Actions: lint + test + build на PR. Auto-deploy main → production.

=== 4. ENV ===
По docs/07-deployment.md §Environment Variables.

=== Проверки ===
1. docker-compose up — все сервисы healthy
2. CI pipeline green
3. Production URL доступен
```

---

### E6 — Offline Mode (Scanner) — post-MVP

```
Offline mode для Gate Scanner.

=== Зависимости ===
Требует: Scanner (S.10-11), verify (S.5).

=== Контекст ===
Прочитай docs/05-qr-and-anti-fraud.md §Offline Strategy.

=== Реализация ===
3 политики: pessimistic, optimistic, time-window.
Кэш: загрузить билеты ивента в SQLite при запуске.
Offline verify: Ed25519 + expiration + nonce локально.
Delta sync: при reconnect → отправить offline scans → conflict resolution.
UI: Online / Offline индикатор. Настройка policy per event.

=== Проверки ===
1. npx tsc --noEmit — 0 ошибок
2. WiFi off → scan → WiFi on → sync
3. Конфликт (уже used на сервере) → помечен
```

---

### E7 — Marketplace (вторичный рынок) — post-MVP

```
Модуль перепродажи билетов.

=== Зависимости ===
Требует: Payment Gateways (B2), ЛК (C4).

=== Контекст ===
Прочитай docs/12-payments-and-marketplace.md §Secondary Market.

=== Backend ===
POST /marketplace/listings — создать (seller = owner)
GET /marketplace/events/:id/listings — активные
POST /marketplace/listings/:id/buy — купить
DELETE /marketplace/listings/:id — отменить

Логика: price ceiling/floor из resale_policies.
Royalty: seller 87.5% / organizer 10% / platform 2.5%.
NFT transfer: SPL token + ATA creation. Только transferable types.

=== UI ===
Секция на публичной странице. Кнопка «Продать» в /my/tickets/:id.

=== Проверки ===
1. pnpm build
2. List → buy → royalty correct
3. Price > ceiling → 400
```

---

### E8 — GitHub Preparation

```
Подготовка к публикации на GitHub.

=== Самая последняя сессия — после всех остальных ===

1. LICENSE (MIT)
2. CONTRIBUTING.md: setup, code style, PR process, ADR links
3. .github/ISSUE_TEMPLATE/ (bug, feature)
4. .github/workflows/ci.yml (lint + test + build)
5. Root README.md: hero banner, description, features, Quick Start, screenshots, architecture, docs link

Всё на английском.

=== Проверки ===
1. GitHub Actions CI green
2. README renders correctly
3. Все ссылки работают
```

---

## Ожидаемые сроки

| Волна | Сессий | Дней | Результат | Статус |
|-------|--------|------|-----------|--------|
| MVP (S.1-11) | 12 | 5 | Backend + Dashboard + Scanner | Done |
| **Wave A** | **4** | **2** | **Backend Data Layer** | Следующий |
| **Wave B** | **4** | **2** | **Payments** | После A |
| **Wave C** | **6** | **3** | **Public Frontend** | После A+B |
| **Wave D** | **5** | **2-3** | **Platform Features** | После C |
| **Wave E** | **8** | **3-4** | **Infra + Quality + Post-MVP** | После D |
| **Итого** | **39** | **~17-19** | **Production-ready** | |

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

=== Зависимости ===
Требуется: [список модулей/сессий].

=== Контекст ===
Прочитай docs/[номер]-[название].md — полная спецификация.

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
