# 4. API Reference — Verifier API

## Base URL

```
Development: http://localhost:9000/api/v1
Production:  https://api.ticketing.example.com/api/v1
```

## Аутентификация

Защищённые endpoints требуют JWT Bearer Token:

```
Authorization: Bearer <jwt_token>
```

**Публичные endpoints (без JWT):**
- `GET /events/public`, `GET /events/public/:slug`, `GET /events/public/featured`
- `POST /events/:eventId/purchase`
- `GET /venues/:id/layout`, `GET /venues/:id/seats/availability`
- `POST /venues/:id/seats/lock`, `POST /venues/:id/seats/unlock`
- `WS /venues/:id/seats/live`
- `POST /verify`

### Rate Limiting

| Endpoint | Limit | Window | Ключ |
|----------|-------|--------|------|
| `GET /events/public*` | 100 req | 60s | IP |
| `POST /venues/*/seats/lock` | 10 req | 1s | IP |
| `POST /events/*/purchase` | 5 req | 60s | IP |
| `POST /verify` | 120 req | 60s | gateId |
| `POST /webhooks/*` | 1000 req | 60s | source IP |

### Cache Headers (публичные GET endpoints)

| Endpoint | Header |
|----------|--------|
| `GET /events/public` | `Cache-Control: s-maxage=10, stale-while-revalidate=30` |
| `GET /events/public/:slug` | `Cache-Control: s-maxage=5, stale-while-revalidate=30` |
| `GET /venues/:id/layout` | `Cache-Control: s-maxage=300` |
| `GET /venues/:id/seats/availability` | `Cache-Control: no-cache` |

Аутентификация основана на email/password (основной flow) и wallet auth (legacy):

1. **Email/Password (primary):** `POST /auth/register` → `POST /auth/email-login` → JWT
2. **Wallet (legacy):** `GET /auth/nonce` → подпись → `POST /auth/login` → JWT
3. **Token (attendee):** `POST /auth/token-login` → JWT (для ссылок из email)

> JWT содержит `userId` (UUID), `email`, `role` (admin | organizer | scanner).

---

## Auth Endpoints

### `POST /auth/register`

Регистрация нового пользователя.

**Request Body:**

```json
{
  "email": "org@example.com",
  "password": "securePassword123",
  "displayName": "Иванов Иван",
  "role": "organizer"
}
```

**Response 201:**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "expiresIn": 86400,
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "org@example.com",
    "role": "organizer"
  }
}
```

### `POST /auth/email-login`

Вход по email/password.

**Request Body:**

```json
{
  "email": "org@example.com",
  "password": "securePassword123"
}
```

**Response 200:**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "expiresIn": 86400,
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "org@example.com",
    "role": "organizer"
  }
}
```

### `POST /auth/token-login`

Авто-логин через authToken (из email-ссылки на билет). Используется в ЛК (`/my/tickets`).

**Request Body:**

```json
{
  "token": "auth_token_from_email_link"
}
```

### `GET /auth/nonce` *(legacy, wallet auth)*

Получить nonce для подписи Solana wallet.

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `wallet` | string | ✅ | Solana wallet address (base58) |

### `POST /auth/login` *(legacy, wallet auth)*

Аутентификация по подписи wallet.

---

## Event Endpoints

### `POST /events`

Создать мероприятие. Требуется JWT.

**Request Body:**

```json
{
  "title": "DevConf Almaty 2026",
  "description": "Annual developer conference in Almaty",
  "venue": "Almaty Arena, Almaty, Kazakhstan",
  "startAt": "2026-06-15T09:00:00+05:00",
  "endAt": "2026-06-15T18:00:00+05:00",
  "imageUrl": "https://example.com/event-image.png",
  "network": "devnet"
}
```

**Response 201:**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "title": "DevConf Almaty 2026",
  "status": "draft",
  "gatePubkey": "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
  "createdAt": "2026-05-01T10:00:00Z"
}
```

### `GET /events`

Список мероприятий организатора.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `status` | string | all | Фильтр по статусу |
| `page` | number | 1 | Страница |
| `limit` | number | 20 | Количество на страницу |

**Response 200:**

```json
{
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "title": "DevConf Almaty 2026",
      "venue": "Almaty Arena",
      "startAt": "2026-06-15T09:00:00Z",
      "status": "active",
      "ticketsSold": 150,
      "ticketsUsed": 0
    }
  ],
  "meta": {
    "total": 3,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  }
}
```

### `GET /events/:id`

Детали мероприятия.

### `PATCH /events/:id`

Обновить мероприятие (только draft/active).

### `POST /events/:id/activate`

Активировать мероприятие (draft → active).

### `POST /events/:id/complete`

Завершить мероприятие (active → completed).

### `POST /events/:id/cancel`

Отменить мероприятие (draft/active → cancelled). Все активные билеты автоматически переводятся в статус `revoked`. Участники получают уведомление (если email указан).

---

## Ticket Type Endpoints

### `POST /events/:eventId/ticket-types`

Создать тип билета.

**Request Body:**

```json
{
  "name": "Standard",
  "description": "General admission",
  "priceSol": 0.5,
  "priceFiat": 5000,
  "currency": "KZT",
  "maxSupply": 200,
  "maxEntries": 1,
  "transferable": false,
  "metadataUri": "https://arweave.net/template..."
}
```

**Response 201:**

```json
{
  "id": "660e8400-e29b-41d4-a716-446655440001",
  "eventId": "550e8400-e29b-41d4-a716-446655440000",
  "name": "Standard",
  "priceSol": 0.5,
  "maxSupply": 200,
  "mintedCount": 0,
  "createdAt": "2026-05-01T10:30:00Z"
}
```

### `GET /events/:eventId/ticket-types`

Список типов билетов для мероприятия.

---

## Ticket Endpoints

### `POST /tickets/mint`

Минт нового билета (NFT). Требуется JWT организатора.

Минт использует **атомарную проверку лимита**:
```sql
UPDATE ticket_types 
SET minted_count = minted_count + 1 
WHERE id = $1 AND (max_supply IS NULL OR minted_count < max_supply)
RETURNING minted_count;
-- Если 0 rows affected → 409 Conflict: max supply reached
```

**Request Body:**

```json
{
  "eventId": "550e8400-e29b-41d4-a716-446655440000",
  "ticketTypeId": "660e8400-e29b-41d4-a716-446655440001",
  "recipientWallet": "BvZpFPgREzmYXCFQj3Ag6ogfJBF9dDrmagxLyFqBhWuP",
  "seat": "A12"
}
```

**Response 201:**

```json
{
  "id": "770e8400-e29b-41d4-a716-446655440002",
  "mintAddress": "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
  "txSignature": "5KtPn1LGhxpFjCxMJMmEHZRhMr...",
  "ownerWallet": "BvZpFPgREzmYXCFQj3Ag6ogfJBF9dDrmagxLyFqBhWuP",
  "status": "active",
  "createdAt": "2026-05-15T10:00:00Z"
}
```

### `GET /tickets/:id`

Получить информацию о билете.

### `GET /tickets/by-mint/:mintAddress`

Получить билет по mint address.

### `GET /tickets/my`

Билеты текущего пользователя (по JWT).

### `POST /tickets/:id/revoke`

Отозвать билет (только организатор).

### `GET /tickets/:id/qr`

Получить свежий QR-код для билета. Требуется JWT (только владелец).

QR обновляется каждые 4 минуты, TTL = 5 минут. Клиент должен запрашивать новый QR до истечения текущего.

**Response 200:**

```json
{
  "qrPayload": "eyJ2IjoxLCJlaWQiOiI1NTBlODQwMC1lMjli...",
  "expiresAt": "2026-06-15T09:35:00Z",
  "refreshAfter": "2026-06-15T09:34:00Z"
}
```

Содержимое `qrPayload` — Base64-encoded signed JSON (формат описан в [05-qr-and-anti-fraud.md](./05-qr-and-anti-fraud.md)):

```json
{
  "v": 1,
  "eid": "550e8400-e29b-41d4-a716-446655440000",
  "tid": "770e8400-e29b-41d4-a716-446655440002",
  "mint": "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
  "wal": "BvZpFPgREzmYXCFQj3Ag6ogfJBF9dDrmagxLyFqBhWuP",
  "exp": 1718450400,
  "non": "a7f3b9c2d1e8",
  "sig": "3Ht7Kj9Lm2Np4Qr6St8Uv0Wx2Yz..."
}
```

---

## Verification Endpoints

> ⚠️ **Самая критичная часть API** — используется Gate Scanner'ом в реальном времени.

### `POST /verify`

**Атомарная** верификация + пометка билета (verify + mark-used в одной DB-транзакции).

Это **не два отдельных запроса** — верификация и пометка `used` происходят внутри одной PostgreSQL-транзакции с `SELECT ... FOR UPDATE`, что предотвращает race condition при нескольких гейтах.

**Не требует JWT** — авторизация через Ed25519 подпись в payload.

**Request Body:**

```json
{
  "payload": "eyJ2IjoxLCJlaWQiOiI1NTBlODQwMC1lMjli...",
  "gateId": "gate-main-entrance"
}
```

Где `payload` — это Base64-encoded signed JSON (короткие ключи):

```json
{
  "v": 1,
  "eid": "550e8400-e29b-41d4-a716-446655440000",
  "tid": "770e8400-e29b-41d4-a716-446655440002",
  "mint": "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
  "wal": "BvZpFPgREzmYXCFQj3Ag6ogfJBF9dDrmagxLyFqBhWuP",
  "exp": 1718450400,
  "non": "a7f3b9c2d1e8",
  "sig": "3Ht7Kj9Lm2Np4Qr6St8Uv0Wx2Yz..."
}
```

**Внутренняя логика (псевдокод):**

```sql
BEGIN;
  -- 1. Найти билет с блокировкой строки
  SELECT * FROM tickets WHERE id = $tid FOR UPDATE;
  
  -- 2. Все проверки (sig, exp, nonce, status, wallet, entry_count)
  
  -- 3. На успехе — атомарно обновить
  UPDATE tickets SET entry_count = entry_count + 1, 
    status = CASE WHEN entry_count + 1 >= max_entries THEN 'used' ELSE status END,
    used_at = CASE WHEN entry_count + 1 >= max_entries THEN NOW() ELSE used_at END,
    updated_at = NOW()
  WHERE id = $tid;
  
  -- 4. Записать scan_log
  INSERT INTO scan_logs (...) VALUES (...);
COMMIT;
```

**Проверки верификации (в порядке выполнения):**

1. ✅ Base64 → JSON десериализация валидна
2. ✅ Версия формата `v == 1`
3. ✅ Payload не просрочен (`exp > now`)
4. ✅ Подпись payload валидна (Ed25519, проверка по `gate_pubkey`)
5. ✅ Nonce не использован (anti-replay)
6. ✅ Билет существует в базе
7. ✅ `eid` совпадает с `event_id` билета
8. ✅ Мероприятие в статусе `active`
9. ✅ Билет в статусе `active`
10. ✅ `wal` совпадает с `owner_wallet` билета
11. ✅ `entry_count < max_entries`

**Response 200 (Valid):**

```json
{
  "result": "valid",
  "ticket": {
    "id": "770e8400-e29b-41d4-a716-446655440002",
    "type": "Standard",
    "seat": "A12",
    "ownerWallet": "BvZpFPgR...hWuP",
    "entryCount": 1,
    "maxEntries": 1
  },
  "event": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "title": "DevConf Almaty 2026"
  },
  "scanId": "880e8400-e29b-41d4-a716-446655440003"
}
```

**Response 200 (Invalid):**

```json
{
  "result": "used",
  "reason": "Ticket already used at 2026-06-15T09:45:00Z (gate: main-entrance)",
  "scanId": "990e8400-e29b-41d4-a716-446655440004"
}
```

> **Примечание:** Все результаты (valid, used, invalid, expired, revoked) возвращают HTTP 200. Статус `result` определяет семантику ответа. Ошибки 4xx/5xx — только для технических проблем (bad request, server error).

### `POST /verify/dry-run`

Проверка билета **без изменения состояния** (без пометки used). Для тестирования и отладки.

Тело запроса и ответ аналогичны `POST /verify`, но `entry_count` не увеличивается.

---

## Audit Log Endpoints

### `GET /events/:eventId/scan-logs`

Журнал сканирований мероприятия. Требуется JWT организатора.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `result` | string | all | Фильтр по результату: `valid`, `used`, `invalid` |
| `gateId` | string | all | Фильтр по точке входа |
| `from` | ISO 8601 | — | Начало периода |
| `to` | ISO 8601 | — | Конец периода |
| `page` | number | 1 | Страница |
| `limit` | number | 50 | Количество |

**Response 200:**

```json
{
  "data": [
    {
      "id": "880e8400-e29b-41d4-a716-446655440003",
      "ticketId": "770e8400-e29b-41d4-a716-446655440002",
      "result": "valid",
      "gateId": "gate-main-entrance",
      "scannerWallet": "scanner_pubkey...",
      "scannedAt": "2026-06-15T09:30:00Z"
    }
  ],
  "meta": {
    "total": 142,
    "validCount": 130,
    "usedCount": 8,
    "invalidCount": 4
  }
}
```

### `GET /events/:eventId/scan-logs/export`

Экспорт журнала в CSV.

**Query Parameters:** те же, что у `GET /scan-logs`.

**Response:** CSV file download.

---

## Live Updates (WebSocket)

### `WS /live` (Socket.IO namespace)

WebSocket для реального времени statistic в Dashboard организатора. Использует Socket.IO с room-based подпиской.

**Подключение (Socket.IO):**

```javascript
const socket = io('http://localhost:9000/live', {
  query: { token: '<jwt>' },
  transports: ['websocket', 'polling'],
});
```

> При подключении сервер верифицирует JWT. Если токен невалидный или отсутствует — соединение разрывается с ошибкой.

**Client → Server messages:**

| Event | Payload | Описание |
|-------|---------|----------|
| `join` | `{ eventId: "uuid" }` | Подписка на обновления ивента. Сервер проверяет ownership. |
| `leave` | `{ eventId: "uuid" }` | Отписка от обновлений ивента. |

**Server → Client messages:**

```json
{ "type": "scan", "data": {
    "result": "valid",
    "gateId": "gate-main-entrance",
    "ticketType": "Standard",
    "timestamp": "2026-06-15T09:30:00Z"
}}
```

```json
{ "type": "stats", "data": {
    "totalEntered": 142,
    "totalTickets": 250,
    "flowPerMinute": 12,
    "byGate": { "gate-main-entrance": 90, "gate-side": 52 }
}}
```

| Event | Когда | Описание |
|-------|-------|----------|
| `joined` | После `join` | `{ eventId }` — подтверждение подписки |
| `scan` | На каждый скан | Результат сканирования в реальном времени |
| `stats` | На каждый скан | Агрегированная статистика (in-memory, обновляется мгновенно) |
| `error` | При ошибке | `{ message }` — auth error, access denied и т.д. |

> **Fallback:** если WebSocket недоступен, Dashboard может использовать polling `GET /events/:id/scan-logs?from=<lastSeen>` каждые 5 секунд.

---

## Purchase Endpoints

> Полная архитектура платежей — в [12-payments-and-marketplace.md](./12-payments-and-marketplace.md).

### `POST /events/:eventId/purchase`

Создать заказ и получить данные для оплаты. **Не требует JWT** — публичный endpoint.

**Request Headers:**

| Header | Required | Description |
|--------|----------|-------------|
| `Idempotency-Key` | ✅ | Client-generated UUID. Предотвращает дублирование заказов при двойном клике/ретрае. |

**Request Body:**

```json
{
  "ticketTypeId": "660e8400-e29b-41d4-a716-446655440001",
  "quantity": 1,
  "seat": "A12",
  "seatId": "990e8400-e29b-41d4-a716-446655440099",
  "paymentMethod": "kaspi",
  "buyerWallet": null,
  "buyerEmail": "user@example.com",
  "buyerPhone": "+77001234567"
}
```

> **`seat` vs `seatId`:** Для мероприятий без seatmap (GA) используется `seat` (string, optional). Для мероприятий с seatmap — `seatId` (UUID из `event_seats`). Backend проверяет lock в `event_seats` при наличии `seatId`.

**Response 201:** зависит от `paymentMethod`:

| Method | Поля в `payment` |
|--------|-------------------|
| `sol` | `recipientWallet`, `amountSol`, `memo` (orderId) |
| `kaspi` | `kaspiQrUrl`, `kaspiQrImage`, `amount`, `currency` |
| `stripe` | `clientSecret` (Stripe PaymentIntent), `publishableKey` |
| `cloudpayments` | `transactionId`, `redirectUrl` |

### `POST /orders/:orderId/confirm-sol`

Подтвердить оплату SOL (покупатель отправляет TX signature). Backend верифицирует TX on-chain.

```json
{ "txSignature": "5KtPn1LGhxpFjCxMJMmEHZRhMr..." }
```

### `GET /orders/:orderId`

Статус заказа. Покупатель поллит каждые 3 сек.

### `POST /orders/:orderId/cancel`

Отменить заказ (только `pending`).

### Webhook Endpoints (внутренние)

```
POST /webhooks/kaspi          — Kaspi уведомляет об оплате
POST /webhooks/stripe         — Stripe webhook (payment_intent.succeeded)
POST /webhooks/cloudpayments  — CloudPayments callback
```

---

## Order Management Endpoints (Admin)

> Управление заказами. Требуется JWT с ролью `admin` или `organizer`.

### `GET /order/admin` 🔒

Список всех заказов (paginated). Организатор видит только заказы своих мероприятий.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | number | 1 | Номер страницы |
| `limit` | number | 20 | Количество на страницу |
| `status` | string | all | Фильтр по статусу: `pending`, `completed`, `cancelled`, `expired` |
| `paymentStatus` | string | all | Фильтр по статусу оплаты: `pending`, `paid`, `refunded`, `failed` |
| `eventId` | UUID | — | Фильтр по мероприятию |
| `paymentMethod` | string | — | Фильтр: `kaspi`, `stripe`, `sol`, `cloudpayments` |
| `search` | string | — | Поиск по email покупателя или orderId |

**Response 200:**

```json
{
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "status": "completed",
      "paymentStatus": "paid",
      "totalAmount": 15000,
      "currency": "KZT",
      "paymentMethod": "kaspi",
      "buyerEmail": "buyer@example.com",
      "buyerPhone": "+77001234567",
      "itemCount": 2,
      "event": { "id": "...", "title": "DevConf Almaty 2026", "slug": "devconf-almaty-2026" },
      "createdAt": "2026-06-01T10:00:00Z",
      "paidAt": "2026-06-01T10:05:00Z",
      "refundedAt": null
    }
  ],
  "total": 42,
  "page": 1,
  "limit": 20
}
```

### `GET /order/admin/:id` 🔒

Полные детали заказа со всеми связями.

**Response 200:**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",
  "paymentStatus": "paid",
  "totalAmount": 15000,
  "currency": "KZT",
  "paymentMethod": "kaspi",
  "buyerEmail": "buyer@example.com",
  "buyerPhone": "+77001234567",
  "paidAt": "2026-06-01T10:05:00Z",
  "refundedAt": null,
  "refundReason": null,
  "event": { "id": "...", "title": "DevConf Almaty 2026", "slug": "devconf-almaty-2026" },
  "items": [
    {
      "id": "item-uuid",
      "ticketTypeName": "VIP",
      "seat": "A12",
      "price": 7500,
      "ticketId": "ticket-uuid"
    }
  ],
  "createdAt": "2026-06-01T10:00:00Z"
}
```

---

## Refund Endpoints

### `POST /orders/:orderId/refund`

Покупатель инициирует возврат. **Не требует JWT** — доступ по UUID заказа. Ограничен окном 72 часа с момента оплаты. Мероприятие не должно было начаться.

**Request Body:**

```json
{
  "reason": "Купил лишний билет"
}
```

**Response 200:**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "cancelled",
  "paymentStatus": "refunded",
  "refundedAt": "2026-06-02T10:00:00Z",
  "refundReason": "Купил лишний билет"
}
```

### `POST /admin/orders/:orderId/refund` 🔒

Admin/Organizer возврат — без временных ограничений. Требуется JWT с ролью `admin` или `organizer`.

**Request Body:** аналогично `POST /orders/:orderId/refund`.

---

## Venue Endpoints

> Конструктор залов и управление местами. Архитектура — в [17-frontend-primary-market.md](./17-frontend-primary-market.md) §Venue Hall Builder.

### `POST /admin/venues` 🔒

Создать зал. Требуется JWT (организатор).

**Request Body:**

```json
{
  "name": "Almaty Arena — Главный зал",
  "layout": {
    "sections": [
      {
        "id": "parterre",
        "name": "Партер",
        "type": "seated",
        "rows": [
          {
            "label": "A",
            "seats": [
              { "label": "1", "x": 100, "y": 200 },
              { "label": "2", "x": 130, "y": 200 }
            ]
          }
        ]
      }
    ]
  },
  "width": 1200,
  "height": 800
}
```

**Response 201:**

```json
{
  "id": "vvv88400-e29b-41d4-a716-446655440050",
  "name": "Almaty Arena — Главный зал",
  "totalSeats": 250,
  "createdAt": "2026-06-01T10:00:00Z"
}
```

> При сохранении: backend денормализует layout → `venue_seats` (bulk insert), обновляет `total_seats`.

### `PUT /admin/venues/:id` 🔒

Обновить схему зала. Только если нет активных мероприятий с этим залом.

**Request Body:** аналогично `POST /admin/venues`.

### `GET /venues/:id/layout`

Публичный endpoint — JSON-схема зала для отрисовки seatmap.

**Response Headers:** `Cache-Control: public, max-age=300` (CDN 5 мин)

**Response 200:**

```json
{
  "id": "vvv88400-e29b-41d4-a716-446655440050",
  "name": "Almaty Arena",
  "width": 1200,
  "height": 800,
  "totalSeats": 250,
  "sections": [
    {
      "id": "parterre",
      "name": "Партер",
      "type": "seated",
      "color": "#4F46E5",
      "rows": [
        {
          "label": "A",
          "seats": [
            { "id": "seat-uuid-1", "label": "1", "x": 100, "y": 200 },
            { "id": "seat-uuid-2", "label": "2", "x": 130, "y": 200 }
          ]
        }
      ]
    }
  ]
}
```

### `GET /venues/:id/seats/availability`

Статусы всех мест для конкретного мероприятия. **Не кэшируется.**

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `eventId` | UUID | ✅ | ID мероприятия |

**Response Headers:** `Cache-Control: no-store`

**Response 200:**

```json
{
  "seats": {
    "seat-uuid-1": "available",
    "seat-uuid-2": "locked",
    "seat-uuid-3": "sold"
  },
  "summary": {
    "total": 250,
    "available": 180,
    "locked": 20,
    "sold": 50
  }
}
```

### `POST /venues/:id/seats/lock`

Заблокировать место (на 10 мин). Atomic: Redis `SET NX EX 600` + DB update.

**Request Body:**

```json
{
  "eventId": "550e8400-e29b-41d4-a716-446655440000",
  "seatId": "seat-uuid-1"
}
```

**Response 200:**

```json
{
  "locked": true,
  "seatId": "seat-uuid-1",
  "lockedUntil": "2026-06-15T09:10:00Z"
}
```

**Response 409:**

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Место временно занято другим пользователем"
}
```

### `POST /venues/:id/seats/unlock`

Разблокировать место (только владелец lock'а).

```json
{
  "eventId": "550e8400-e29b-41d4-a716-446655440000",
  "seatId": "seat-uuid-1"
}
```

### `WS /venues/:id/seats/live`

WebSocket для real-time обновлений статусов мест. Не требует JWT.

**Подключение (Socket.IO):**

```javascript
const socket = io(`/venues/${venueId}/seats/live`, {
  query: { eventId: '550e8400-...' },
  transports: ['websocket'],
});
```

**Server → Client messages:**

| Event | Payload | Описание |
|-------|---------|----------|
| `seat_locked` | `{ seatId, lockedUntil }` | Место заблокировано другим пользователем |
| `seat_unlocked` | `{ seatId }` | Место освободилось (истёк lock или отмена) |
| `seat_sold` | `{ seatId }` | Место продано |
| `batch_update` | `{ seats: { [id]: status } }` | Пакетное обновление (после cron unlock) |

**Reconnect strategy:** exponential backoff (1s, 2s, 4s, max 30s). При reconnectе клиент запрашивает `GET /venues/:id/seats/availability` для full state sync.

---

## Marketplace Endpoints

> Полная архитектура marketplace — в [12-payments-and-marketplace.md](./12-payments-and-marketplace.md).

### `POST /marketplace/listings`

Создать листинг (выставить билет на продажу). Требуется JWT владельца.

```json
{
  "ticketId": "770e8400-e29b-41d4-a716-446655440002",
  "priceSol": 0.8,
  "priceFiat": 8000,
  "currency": "KZT",
  "expiresIn": 86400
}
```

**Верификация:** caller == owner, ticket active, type transferable, resale enabled, price within ceiling.

### `GET /marketplace/events/:eventId/listings`

Список доступных билетов на вторичном рынке для ивента.

### `POST /marketplace/listings/:id/buy`

Купить билет со вторичного рынка. Поддерживает все способы оплаты.

```json
{
  "paymentMethod": "sol",
  "buyerWallet": "BvZpFPgREzmYXCFQj3Ag6ogfJBF9dDrmagxLyFqBhWuP"
}
```

### `DELETE /marketplace/listings/:id`

Отменить листинг (только seller).

---

## Error Responses

Все ошибки возвращаются в едином формате:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Ticket type max supply reached",
  "timestamp": "2026-05-15T10:00:00Z"
}
```

### Коды ошибок

| HTTP Code | Описание |
|-----------|----------|
| `400` | Невалидный запрос |
| `401` | Не авторизован (JWT невалидный или отсутствует) |
| `403` | Нет доступа (не организатор данного ивента / не владелец билета) |
| `404` | Ресурс не найден |
| `409` | Конфликт (билет уже отозван, max supply достигнут, sold out) |
| `429` | Rate limit превышен |
| `500` | Внутренняя ошибка сервера |

## Rate Limiting

| Endpoint | Лимит | Окно | Ключ лимита |
|----------|-------|------|-------------|
| `POST /verify` | 120 req | 1 мин | per `gateId` |
| `POST /verify` (без gate) | 10 req | 1 мин | per IP |
| `POST /tickets/mint` | 30 req | 1 мин | per JWT |
| `GET /tickets/:id/qr` | 30 req | 1 мин | per JWT |
| `POST /events/:id/purchase` | 60 req | 1 мин | per IP |
| `POST /marketplace/listings` | 10 req | 1 мин | per JWT |
| `POST /marketplace/listings/:id/buy` | 30 req | 1 мин | per IP |
| `POST /webhooks/*` | 300 req | 1 мин | per IP (gateway IPs whitelisted) |
| Остальные | 60 req | 1 мин | per JWT/IP |
