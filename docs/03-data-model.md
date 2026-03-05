# 3. Data Model

## Обзор

Система использует **гибридную модель данных**:
- **On-chain** — право владения билетом (NFT), метаданные мероприятия
- **Off-chain** — операционные данные (used/not used, scan logs, event management)

---

## On-chain: Solana NFT Metadata

Каждый билет минтится как NFT с метаданными в формате Metaplex Token Metadata Standard.

### NFT Metadata Schema

```json
{
  "name": "Ticket #0042 — DevConf Almaty 2026",
  "symbol": "TICKET",
  "description": "Standard entry ticket for DevConf Almaty 2026",
  "image": "https://arweave.net/...",
  "external_url": "https://ticketing.example.com/ticket/0042",
  "attributes": [
    { "trait_type": "eventId",    "value": "550e8400-e29b-41d4-a716-446655440000" },
    { "trait_type": "ticketType", "value": "standard" },
    { "trait_type": "seat",       "value": "GA" },
    { "trait_type": "issuer",     "value": "DevConf KZ" },
    { "trait_type": "issuedAt",   "value": "2026-05-15T10:00:00Z" },
    { "trait_type": "maxEntries", "value": "1" }
  ],
  "properties": {
    "category": "ticket",
    "files": [
      {
        "uri": "https://arweave.net/...",
        "type": "image/png"
      }
    ]
  }
}
```

### Ключевые атрибуты

| Атрибут | Тип | Описание |
|---------|-----|----------|
| `eventId` | UUID string | Уникальный ID мероприятия (совпадает с off-chain `events.id`) |
| `ticketType` | string | Тип билета: `standard`, `vip`, `backstage`, ... |
| `seat` | string | Место / зона (опционально). `"GA"` = general admission |
| `issuer` | string | Название организатора |
| `issuedAt` | ISO 8601 | Дата/время выпуска |
| `maxEntries` | number | Максимальное количество входов (1 = однократный, 0 = безлимит) |

---

## Off-chain: PostgreSQL Schema

### ER Diagram

```
┌──────────────┐       ┌───────────────┐       ┌──────────────┐
│  organizers  │       │  ticket_types │       │   tickets    │
├──────────────┤       ├───────────────┤       ├──────────────┤
│ id (PK)      │       │ id (PK)       │───┐   │ id (PK)      │
│ wallet_addr  │       │ event_id (FK) │   └──▶│ type_id (FK) │
│ display_name │       │ name          │       │ event_id(FK) │
│ email        │       │ price_sol     │       │ mint_address │
│ created_at   │       │ price_fiat    │       │ owner_wallet │
│ updated_at   │       │ max_supply    │       │ status       │
└──────┬───────┘       │ max_entries   │       │ used_at      │
       │               │ minted_count  │       │ entry_count  │
       │               │ transferable  │       │ created_at   │
       │               │ created_at    │       │ updated_at   │
       ▼               │ updated_at    │       └──────┬───────┘
┌──────────────┐       └───────┬───────┘              │
│    events    │               │                      │
├──────────────┤               │                      │
│ id (PK)      │◀──────────────┘                      │
│ title        │                                      │
│ description  │       ┌────────────────┐             │
│ venue        │       │   scan_logs    │◀────────────┘
│ start_at     │       ├────────────────┤
│ end_at       │       │ id (PK)        │
│ organizer_id │◀──┐   │ ticket_id (FK) │
│ gate_pubkey  │   │   │ event_id (FK)  │
│ network      │   │   │ gate_id        │
│ status       │   │   │ scanner_wallet │
│ created_at   │   │   │ result         │
│ updated_at   │   │   │ reason         │
└──────────────┘   │   │ payload_raw    │
                   │   │ ip_address     │
                   │   │ scanned_at     │
                   │   └────────────────┘
                   │
                   └── organizer_id → organizers.id
```

---

### Table: `organizers`

Организаторы мероприятий. Создаются автоматически при первом `POST /auth/login` (upsert по `wallet_address`).

```sql
CREATE TABLE organizers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address  VARCHAR(44) UNIQUE NOT NULL,    -- Solana base58 address (32-44 chars)
  display_name    VARCHAR(255),
  email           VARCHAR(255),
  avatar_url      TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);
```

### Table: `events`

Мастер-данные мероприятий.

```sql
CREATE TABLE events (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title         VARCHAR(255) NOT NULL,
  description   TEXT,
  venue         VARCHAR(255),
  start_at      TIMESTAMPTZ NOT NULL,
  end_at        TIMESTAMPTZ,
  organizer_id  UUID NOT NULL REFERENCES organizers(id),
  gate_pubkey   VARCHAR(44),            -- публичный ключ для проверки подписи QR
  network       VARCHAR(20) DEFAULT 'devnet',  -- devnet | mainnet-beta
  image_url     TEXT,
  status        VARCHAR(20) DEFAULT 'draft',   -- draft | active | completed | cancelled
  
  -- Public market fields (для frontend/)
  slug          VARCHAR(255) UNIQUE,            -- SEO-friendly URL: /events/devconf-almaty-2026
  category      VARCHAR(50),                    -- concerts | sports | exhibitions | education | other
  city          VARCHAR(100),
  address       TEXT,
  coordinates   JSONB,                          -- { lat: 43.238949, lng: 76.945465 }
  is_featured   BOOLEAN DEFAULT false,
  tags          TEXT[],                         -- для фильтрации и поиска
  venue_id      UUID REFERENCES venues(id),    -- привязка к залу (nullable = GA events)
  
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_events_organizer ON events(organizer_id);
CREATE INDEX idx_events_status ON events(status);
CREATE INDEX idx_events_start ON events(start_at);
CREATE INDEX idx_events_slug ON events(slug);
CREATE INDEX idx_events_catalog 
  ON events(status, start_at, category, city) 
  INCLUDE (slug, title, venue, image_url)
  WHERE status = 'active';
```

### Table: `ticket_types`

Типы билетов в рамках мероприятия.

```sql
CREATE TABLE ticket_types (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name          VARCHAR(100) NOT NULL,          -- Standard, VIP, Backstage
  description   TEXT,
  price_sol     DECIMAL(18, 9),                 -- цена в SOL (null = бесплатно)
  price_fiat    DECIMAL(12, 2),                 -- цена в фиате (для отображения)
  currency      VARCHAR(3) DEFAULT 'KZT',       -- KZT, USD, EUR
  max_supply    INTEGER,                         -- null = без ограничения
  minted_count  INTEGER DEFAULT 0,
  max_entries   INTEGER DEFAULT 1,               -- 1 = однократный вход
  transferable  BOOLEAN DEFAULT false,           -- можно ли передать/перепродать
  metadata_uri  TEXT,                            -- URI шаблона метаданных (Arweave/IPFS)
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW(),
  
  -- Constraint: minted_count cannot exceed max_supply
  CONSTRAINT chk_minted_within_supply 
    CHECK (max_supply IS NULL OR minted_count <= max_supply)
);

CREATE INDEX idx_ticket_types_event ON ticket_types(event_id);
```

> **Атомарный инкремент при минте:**
> ```sql
> UPDATE ticket_types 
> SET minted_count = minted_count + 1, updated_at = NOW()
> WHERE id = $1 AND (max_supply IS NULL OR minted_count < max_supply)
> RETURNING minted_count;
> -- Если 0 rows affected → 409 Conflict: max supply reached
> ```

### Table: `tickets`

Индивидуальные билеты (один NFT = одна запись).

```sql
CREATE TABLE tickets (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      UUID NOT NULL REFERENCES events(id),
  type_id       UUID NOT NULL REFERENCES ticket_types(id),
  mint_address  VARCHAR(44) UNIQUE NOT NULL,     -- Solana NFT mint address
  owner_wallet  VARCHAR(44) NOT NULL,            -- текущий владелец
  tx_signature  VARCHAR(128),                    -- подпись транзакции минта
  status        VARCHAR(20) DEFAULT 'active',    -- active | used | revoked | expired
  used_at       TIMESTAMPTZ,
  entry_count   INTEGER DEFAULT 0,               -- сколько раз использован
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_tickets_event ON tickets(event_id);
CREATE INDEX idx_tickets_mint ON tickets(mint_address);
CREATE INDEX idx_tickets_owner ON tickets(owner_wallet);
CREATE INDEX idx_tickets_status ON tickets(status);
```

> **Атомарная верификация (SELECT FOR UPDATE):**
> ```sql
> BEGIN;
>   SELECT * FROM tickets WHERE id = $tid FOR UPDATE;
>   -- проверки: status, entry_count, wallet...
>   UPDATE tickets 
>     SET entry_count = entry_count + 1,
>         status = CASE WHEN entry_count + 1 >= max_entries THEN 'used' ELSE status END,
>         used_at = CASE WHEN entry_count + 1 >= max_entries THEN NOW() ELSE used_at END,
>         updated_at = NOW()
>     WHERE id = $tid;
>   INSERT INTO scan_logs (...) VALUES (...);
> COMMIT;
> ```

### Table: `scan_logs`

Аудит-лог всех сканирований. Append-only — записи не обновляются и не удаляются.

```sql
CREATE TABLE scan_logs (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id      UUID REFERENCES tickets(id),
  event_id       UUID NOT NULL REFERENCES events(id),
  gate_id        VARCHAR(100),                   -- идентификатор точки входа
  scanner_wallet VARCHAR(44),                    -- кошелёк охранника/сканера
  result         VARCHAR(20) NOT NULL,           -- valid | used | invalid | expired | revoked | offline_valid | conflict
  reason         TEXT,                           -- пояснение при invalid/conflict
  payload_raw    JSONB,                          -- сырой QR payload для аудита
  ip_address     INET,
  user_agent     TEXT,
  is_offline     BOOLEAN DEFAULT false,          -- true = отсканировано в offline mode
  scanned_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_scan_logs_ticket ON scan_logs(ticket_id);
CREATE INDEX idx_scan_logs_event ON scan_logs(event_id);
CREATE INDEX idx_scan_logs_result ON scan_logs(result);
CREATE INDEX idx_scan_logs_time ON scan_logs(scanned_at);
```

### Table: `venues`

Залы (схемы мест для мероприятий с рассадкой). Подробности — в [17-frontend-primary-market.md](./17-frontend-primary-market.md) §Venue Hall Builder.

```sql
CREATE TABLE venues (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id  UUID NOT NULL REFERENCES organizers(id),
  name          VARCHAR(255) NOT NULL,          -- "Almaty Arena — Главный зал"
  layout        JSONB NOT NULL,                 -- VenueLayout JSON (секции, ряды, координаты)
  total_seats   INTEGER NOT NULL DEFAULT 0,     -- кэшированное общее количество мест
  width         INTEGER NOT NULL DEFAULT 1000,  -- canvas width (logical px)
  height        INTEGER NOT NULL DEFAULT 600,   -- canvas height (logical px)
  background_url TEXT,                          -- URL плана зала
  is_template   BOOLEAN DEFAULT false,          -- шаблон для переиспользования
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_venues_organizer ON venues(organizer_id);
```

### Table: `venue_seats`

Денормализованные индивидуальные места (извлечены из `venues.layout` для быстрых запросов и atomic lock'ов).

```sql
CREATE TABLE venue_seats (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id      UUID NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  section_id    VARCHAR(100) NOT NULL,           -- ID секции из layout JSON
  row_label     VARCHAR(50),                     -- "A", "1", "Ряд 15"
  seat_label    VARCHAR(50) NOT NULL,            -- "12", "A5"
  seat_index    INTEGER NOT NULL,                -- порядковый номер для сортировки
  x             REAL NOT NULL,                   -- координата на canvas
  y             REAL NOT NULL,
  price_override DECIMAL(12, 2),                 -- кастомная цена (null = цена секции)
  is_disabled   BOOLEAN DEFAULT false,           -- отключённые места (колонны, проходы)
  
  UNIQUE(venue_id, section_id, row_label, seat_label)
);

CREATE INDEX idx_venue_seats_venue ON venue_seats(venue_id);
CREATE INDEX idx_venue_seats_section ON venue_seats(venue_id, section_id);
```

### Table: `event_seats`

Статусы мест для конкретного мероприятия. Создаются при привязке venue к event (bulk insert). Redis используется как fast-path для lock/unlock — DB является source of truth.

```sql
CREATE TABLE event_seats (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  venue_seat_id UUID NOT NULL REFERENCES venue_seats(id),
  status        VARCHAR(20) DEFAULT 'available', -- available | locked | sold | reserved | disabled
  locked_by     UUID,                            -- order_id при lock
  locked_until  TIMESTAMPTZ,                     -- TTL блокировки (10 мин)
  ticket_id     UUID REFERENCES tickets(id),     -- привязка к билету после покупки

  UNIQUE(event_id, venue_seat_id)
);

CREATE INDEX idx_event_seats_event ON event_seats(event_id);
CREATE INDEX idx_event_seats_status ON event_seats(event_id, status);
CREATE INDEX idx_event_seats_available ON event_seats(event_id) WHERE status = 'available';
CREATE INDEX idx_event_seats_locked ON event_seats(locked_until) WHERE status = 'locked';
```

> **Инвариант:** при expire order нужно **атомарно** и вернуть `ticket_types.minted_count`, и разблокировать `event_seats.status` — оба в одной DB-транзакции.

### Table: `custodial_wallets`

Custodial-кошельки для участников без Phantom/Solflare. Подробности шифрования — в [02-architecture.md](./02-architecture.md).

```sql
CREATE TABLE custodial_wallets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id       UUID UNIQUE REFERENCES tickets(id),
  wallet_address  VARCHAR(44) UNIQUE NOT NULL,
  encrypted_key   BYTEA NOT NULL,          -- AES-256-GCM encrypted private key
  iv              BYTEA NOT NULL,          -- 12 bytes IV
  auth_tag        BYTEA NOT NULL,          -- 16 bytes GCM auth tag
  auth_token      VARCHAR(128) UNIQUE NOT NULL, -- для доступа через ссылку
  contact_type    VARCHAR(10) NOT NULL,    -- 'email' | 'phone'
  contact_value   VARCHAR(255) NOT NULL,   -- email или phone (hashed)
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_custodial_ticket ON custodial_wallets(ticket_id);
CREATE INDEX idx_custodial_token ON custodial_wallets(auth_token);
```

### Table: `orders`

Заказы на покупку билетов (primary sale). Подробности flow — в [12-payments-and-marketplace.md](./12-payments-and-marketplace.md).

```sql
CREATE TABLE orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        UUID NOT NULL REFERENCES events(id),
  ticket_type_id  UUID NOT NULL REFERENCES ticket_types(id),
  buyer_wallet    VARCHAR(44),                    -- null для fiat-only покупателей
  buyer_email     VARCHAR(255),
  buyer_phone     VARCHAR(20),
  quantity        INTEGER NOT NULL DEFAULT 1,
  seat            VARCHAR(50),
  
  -- Pricing
  price_sol       DECIMAL(18, 9),                 -- цена в SOL (null если fiat)
  price_fiat      DECIMAL(12, 2),                 -- цена в фиате
  currency        VARCHAR(3) DEFAULT 'KZT',       -- KZT, USD, EUR
  
  -- Payment
  payment_method  VARCHAR(20) NOT NULL,           -- 'sol' | 'kaspi' | 'stripe' | 'cloudpayments'
  payment_status  VARCHAR(20) DEFAULT 'pending',  -- pending | processing | paid | failed | refunded
  payment_id      VARCHAR(255),                   -- ID из платёжной системы
  paid_at         TIMESTAMPTZ,
  
  -- Minting
  mint_status     VARCHAR(20) DEFAULT 'pending',  -- pending | minting | minted | failed
  ticket_id       UUID REFERENCES tickets(id),    -- заполняется после минта
  
  -- Meta
  status          VARCHAR(20) DEFAULT 'pending',  -- pending | completed | cancelled | expired
  expires_at      TIMESTAMPTZ,                    -- время жизни заказа (15 мин)
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_orders_event ON orders(event_id);
CREATE INDEX idx_orders_payment ON orders(payment_status);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_expires ON orders(expires_at);
```

### Table: `payments`

Детали платёжных транзакций. Одна запись на каждый платёж.

```sql
CREATE TABLE payments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        UUID NOT NULL REFERENCES orders(id),
  method          VARCHAR(20) NOT NULL,           -- 'sol' | 'kaspi' | 'stripe' | 'cloudpayments'
  
  -- Fiat details
  external_id     VARCHAR(255),                   -- ID транзакции в платёжной системе
  amount          DECIMAL(12, 2),
  currency        VARCHAR(3),
  
  -- SOL details
  tx_signature    VARCHAR(128),                   -- Solana TX signature
  amount_sol      DECIMAL(18, 9),
  from_wallet     VARCHAR(44),
  to_wallet       VARCHAR(44),                    -- treasury wallet
  
  -- Status
  status          VARCHAR(20) DEFAULT 'pending',  -- pending | confirmed | failed | refunded
  raw_response    JSONB,                          -- сырой ответ от платёжной системы
  
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payments_order ON payments(order_id);
CREATE INDEX idx_payments_external ON payments(external_id);
```

### Table: `listings`

Листинги на вторичном рынке. Подробности — в [12-payments-and-marketplace.md](./12-payments-and-marketplace.md).

```sql
CREATE TABLE listings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id       UUID NOT NULL REFERENCES tickets(id),
  seller_wallet   VARCHAR(44) NOT NULL,
  
  -- Pricing
  price_sol       DECIMAL(18, 9),
  price_fiat      DECIMAL(12, 2),
  currency        VARCHAR(3) DEFAULT 'KZT',
  
  -- Status
  status          VARCHAR(20) DEFAULT 'active',  -- active | sold | cancelled | expired
  expires_at      TIMESTAMPTZ,
  
  -- Buyer (заполняется при покупке)
  buyer_wallet    VARCHAR(44),
  buyer_email     VARCHAR(255),
  sold_at         TIMESTAMPTZ,
  
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_listings_ticket ON listings(ticket_id);
CREATE INDEX idx_listings_status ON listings(status);
```

### Table: `resale_policies`

Настройки перепродажи per event (royalty, price ceiling).

```sql
CREATE TABLE resale_policies (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          UUID UNIQUE NOT NULL REFERENCES events(id),
  resale_enabled    BOOLEAN DEFAULT false,
  royalty_percent   DECIMAL(5, 2) DEFAULT 10.00,    -- % организатору (0-50)
  max_price_mul     DECIMAL(5, 2) DEFAULT 1.50,     -- max цена = original × multiplier
  min_price_mul     DECIMAL(5, 2) DEFAULT 0.50,     -- min цена (защита от демпинга)
  platform_fee_pct  DECIMAL(5, 2) DEFAULT 2.50,     -- комиссия платформы
  created_at        TIMESTAMPTZ DEFAULT NOW()
);
```

---

## Статусы и переходы

### Event Status

```
draft → active → completed (auto-expire tickets)
  │                │
  │                └→ (cron: end_at < NOW → auto-complete)
  └→ cancelled (auto-revoke tickets)
```

| Статус | Описание | Переходы |
|--------|----------|----------|
| `draft` | Черновик, билеты ещё нельзя выпускать | → `active`, → `cancelled` |
| `active` | Продажа/выпуск билетов открыт | → `completed`, → `cancelled` |
| `completed` | Мероприятие завершено (билеты → `expired`) | терминальный |
| `cancelled` | Мероприятие отменено (билеты → `revoked`) | терминальный |

> **При завершении мероприятия:** все билеты в статусе `active` автоматически переводятся в `expired`.
> **При отмене мероприятия:** все билеты в статусе `active` автоматически переводятся в `revoked`.

### Auto-Complete механизм

Два способа завершения мероприятия, обеспечивающие надёжность:

**1. Ручной trigger (организатор):**
```
POST /events/:id/complete → status = 'completed' + batch expire tickets
```

**2. Cron job (safety net):**

```typescript
/**
 * Запускается каждые 15 минут.
 * Автоматически завершает мероприятия, у которых end_at < NOW().
 */
@Cron('0 */15 * * * *') // каждые 15 мин
async autoCompleteExpiredEvents(): Promise<void> {
  const expiredEvents = await this.prisma.event.findMany({
    where: {
      status: 'active',
      endAt: { lt: new Date() },
    },
  });

  for (const event of expiredEvents) {
    await this.prisma.$transaction([
      // 1. Завершить мероприятие
      this.prisma.event.update({
        where: { id: event.id },
        data: { status: 'completed', updatedAt: new Date() },
      }),
      // 2. Expire все active билеты
      this.prisma.ticket.updateMany({
        where: { eventId: event.id, status: 'active' },
        data: { status: 'expired', updatedAt: new Date() },
      }),
    ]);

    this.logger.log(`Auto-completed event ${event.id} (${event.title})`);
  }
}
```

**SQL-эквивалент (для понимания):**

```sql
-- Cron: авто-завершение мероприятий
BEGIN;
  UPDATE events SET status = 'completed', updated_at = NOW()
  WHERE status = 'active' AND end_at < NOW();

  UPDATE tickets SET status = 'expired', updated_at = NOW()
  WHERE event_id IN (
    SELECT id FROM events WHERE status = 'completed' AND updated_at >= NOW() - INTERVAL '1 minute'
  ) AND status = 'active';
COMMIT;
```

### Ticket Status

```
active → used
  │
  ├→ revoked     (организатор отозвал / ивент отменён)
  └→ expired     (мероприятие завершено, ручным или cron trigger)
```

| Статус | Описание |
|--------|----------|
| `active` | Валидный билет, можно использовать |
| `used` | Использован (`entry_count >= maxEntries`) |
| `revoked` | Отозван организатором или ивент отменён |
| `expired` | Мероприятие завершено, билет необратимо не действителен |

### Scan Result

| Результат | Описание |
|-----------|----------|
| `valid` | Билет валиден, вход разрешён, entry_count инкрементирован |
| `used` | Билет уже использован (max entries достигнут) |
| `invalid` | Билет не найден, wallet mismatch, bad signature, expired QR, replay |
| `expired` | Мероприятие завершено |
| `revoked` | Билет отозван организатором |
| `offline_valid` | Пропущен в offline mode (будет синхронизирован при reconnect) |
| `conflict` | Offline scan конфликтует с online — билет уже использован другим гейтом |

### Дополнительное поле: `offline_policy` на Event

```sql
ALTER TABLE events ADD COLUMN offline_policy VARCHAR(20) DEFAULT 'pessimistic';
-- Значения: 'pessimistic' | 'optimistic' | 'block'
-- Подробности: см. 05-qr-and-anti-fraud.md → Offline Mode
```
