# 12. Payments & Marketplace — Продажа и перепродажа билетов

> Архитектура первичной продажи (Primary Sale) и вторичного рынка (Secondary Market) с dual-rail оплатой: **Fiat** (Kaspi QR, Stripe, CloudPayments) + **SOL**.

---

## Общая схема

```
                    PRIMARY SALE                          SECONDARY MARKET
                    ─────────────                         ────────────────
  Покупатель ──────▶ Публичная страница       Владелец ──▶ Listing
                     ивента                                (цена, условия)
       │                                           │
       ├─ SOL pay ─────────────┐                   │
       ├─ Kaspi QR ────────┐   │                   ▼
       ├─ Stripe card ──┐  │   │            ┌─────────────┐
       └─ CloudPay ──┐  │  │   │            │  Escrow     │
                     │  │  │   │            │  (on-chain  │
                     ▼  ▼  ▼   ▼            │   или DB)   │
               ┌──────────────────┐         └──────┬──────┘
               │  Payment Gateway │                │
               │  Orchestrator    │         Покупатель платит
               └────────┬────────┘          (SOL / fiat)
                        │                          │
                        ▼                          ▼
               ┌──────────────────┐    NFT transfer + royalty
               │  Mint NFT        │    + payout to seller
               │  → покупатель    │
               └──────────────────┘
```

---

## Часть 1: Primary Sale (первичная продажа)

### Модель данных

```sql
-- Заказы (покупки)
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

-- Платежи (детали транзакций)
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

### Order Lifecycle

```
pending ──▶ processing ──▶ paid ──▶ minting ──▶ completed
   │            │                       │
   │            └──▶ failed             └──▶ mint_failed (retry)
   │
   └──▶ expired (TTL 15 мин)
   └──▶ cancelled (покупатель отменил)
```

### API Endpoints

#### `POST /events/:eventId/purchase`

Создать заказ и получить данные для оплаты.

**Headers:**

```
Idempotency-Key: <uuid-v4>    # Защита от дублей (см. 04-api-reference.md)
```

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

> **`seat` vs `seatId`:** Для GA-мероприятий (без зала) используется `seat` (string). Для seatmap-мероприятий — `seatId` (UUID из `event_seats`).

**Response 201:**

```json
{
  "orderId": "aab38400-e29b-41d4-a716-446655440010",
  "status": "pending",
  "expiresAt": "2026-06-15T09:15:00Z",
  "payment": {
    "method": "kaspi",
    "amount": 5000,
    "currency": "KZT",
    "kaspiQrUrl": "https://kaspi.kz/pay/...",
    "kaspiQrImage": "data:image/png;base64,..."
  }
}
```

Ответ зависит от `paymentMethod`:

| Method | Поля в `payment` |
|--------|-------------------|
| `sol` | `recipientWallet`, `amountSol`, `memo` (orderId) |
| `kaspi` | `kaspiQrUrl`, `kaspiQrImage`, `amount`, `currency` |
| `stripe` | `clientSecret` (Stripe PaymentIntent), `publishableKey` |
| `cloudpayments` | `transactionId`, `redirectUrl` |

#### `POST /orders/:orderId/confirm-sol`

Подтвердить оплату SOL (покупатель отправляет TX signature).

```json
{
  "txSignature": "5KtPn1LGhxpFjCxMJMmEHZRhMr..."
}
```

Backend верифицирует TX on-chain: amount, recipient, memo.

#### `GET /orders/:orderId`

Статус заказа. Покупатель может поллить каждые 3 секунды.

#### `POST /orders/:orderId/cancel`

Отменить заказ (только pending).

#### Webhook endpoints (внутренние)

```
POST /webhooks/kaspi      — Kaspi уведомляет об оплате
POST /webhooks/stripe     — Stripe webhook (payment_intent.succeeded)
POST /webhooks/cloudpayments — CloudPayments callback
```

### Flow 1: Оплата SOL

```
Покупатель          Frontend             Backend              Solana
    │                  │                    │                    │
    │── Выбрать билет ─▶│                   │                    │
    │                  │── POST /purchase ──▶│                    │
    │                  │   {method: "sol"}   │                    │
    │                  │◀── orderId + ───────│                    │
    │                  │   recipientWallet   │                    │
    │                  │   + amountSol       │                    │
    │                  │                    │                    │
    │── Confirm in ────▶│                   │                    │
    │   Phantom         │── SOL transfer ───────────────────────▶│
    │                  │◀── tx signature ───────────────────────│
    │                  │                    │                    │
    │                  │── POST /confirm ───▶│── verify TX ──────▶│
    │                  │   {txSignature}     │◀── confirmed ─────│
    │                  │                    │                    │
    │                  │                    │── mint NFT ────────▶│
    │                  │                    │◀── mint address ───│
    │                  │                    │                    │
    │                  │◀── completed ──────│                    │
    │◀── Показать      │   {ticketId,       │                    │
    │   билет          │    mintAddress}     │                    │
```

**Ключевые детали:**
- Backend имеет **treasury wallet** (`TREASURY_WALLET_ADDRESS` в .env)
- Покупатель переводит SOL на treasury wallet с `memo = orderId`
- Backend вызывает `connection.getTransaction(txSig)` для верификации
- Верификация TX: amount ≥ price, recipient == treasury, memo == orderId
- После подтверждения → автоматический mint NFT

```typescript
async function verifySolPayment(
  txSignature: string,
  expectedAmount: number,
  orderId: string,
): Promise<boolean> {
  const tx = await connection.getTransaction(txSignature, {
    commitment: 'confirmed',
    maxSupportedTransactionVersion: 0,
  });

  if (!tx || tx.meta?.err) return false;

  // Проверить: amount, recipient, memo
  const transferInstruction = tx.transaction.message.compiledInstructions
    .find(i => /* SystemProgram.transfer */);
  
  const lamports = transferInstruction?.data; // parse amount
  const recipient = tx.transaction.message.staticAccountKeys[1];

  return (
    lamports >= expectedAmount * LAMPORTS_PER_SOL &&
    recipient.toBase58() === process.env.TREASURY_WALLET_ADDRESS
  );
}
```

### Flow 2: Оплата Kaspi QR (Казахстан)

```
Покупатель          Frontend             Backend              Kaspi
    │                  │                    │                    │
    │── Выбрать билет ─▶│                   │                    │
    │                  │── POST /purchase ──▶│                    │
    │                  │   {method: "kaspi"} │── Create QR ──────▶│
    │                  │                    │◀── qrUrl ──────────│
    │                  │◀── kaspiQrUrl ─────│                    │
    │                  │                    │                    │
    │── Сканирует QR ──────────────────────────── Kaspi App ────▶│
    │   в Kaspi                             │                    │
    │                                       │◀── Webhook: paid ─│
    │                                       │                    │
    │                  │◀── status: paid ───│                    │
    │                  │                    │── mint NFT ──▶ Solana
    │                  │◀── completed ──────│                    │
```

**Kaspi Pay integration:**

```typescript
@Injectable()
export class KaspiPayService {
  private readonly apiUrl = 'https://kaspi.kz/api/payment';

  async createPayment(order: Order): Promise<KaspiPayment> {
    const response = await this.httpService.post(`${this.apiUrl}/create`, {
      merchantId: process.env.KASPI_MERCHANT_ID,
      amount: order.priceFiat,
      currency: 'KZT',
      orderId: order.id,
      description: `Билет: ${order.event.title}`,
      returnUrl: `${process.env.FRONTEND_URL}/orders/${order.id}/success`,
      callbackUrl: `${process.env.API_URL}/webhooks/kaspi`,
    });

    return {
      qrUrl: response.data.qrUrl,
      qrImage: response.data.qrImageBase64,
      paymentId: response.data.paymentId,
    };
  }

  async handleWebhook(body: KaspiWebhookBody): Promise<void> {
    // 1. Verify signature (HMAC)
    if (!this.verifySignature(body)) throw new UnauthorizedException();

    // 2. Find order
    const order = await this.prisma.order.findUnique({
      where: { id: body.orderId },
    });

    // 3. Update payment status
    await this.prisma.payment.update({
      where: { orderId: order.id },
      data: {
        status: 'confirmed',
        externalId: body.transactionId,
        rawResponse: body,
      },
    });

    // 4. Trigger mint
    await this.mintService.mintForOrder(order);
  }
}
```

### Flow 3: Stripe (международные карты)

```typescript
@Injectable()
export class StripePayService {
  private stripe: Stripe;

  constructor() {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  }

  async createPaymentIntent(order: Order): Promise<{ clientSecret: string }> {
    const intent = await this.stripe.paymentIntents.create({
      amount: Math.round(order.priceFiat * 100), // cents
      currency: order.currency.toLowerCase(),
      metadata: {
        orderId: order.id,
        eventId: order.eventId,
        ticketTypeId: order.ticketTypeId,
      },
      automatic_payment_methods: { enabled: true },
    });

    return { clientSecret: intent.client_secret! };
  }

  // Stripe Webhook: payment_intent.succeeded
  async handleWebhook(event: Stripe.Event): Promise<void> {
    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object as Stripe.PaymentIntent;
      const orderId = intent.metadata.orderId;
      
      await this.orderService.markPaid(orderId, {
        externalId: intent.id,
        method: 'stripe',
      });
    }
  }
}
```

### Flow 4: CloudPayments (СНГ карты)

```typescript
@Injectable()
export class CloudPaymentsService {
  async createPayment(order: Order): Promise<CloudPaymentResponse> {
    const response = await this.httpService.post(
      'https://api.cloudpayments.ru/payments/charge',
      {
        Amount: order.priceFiat,
        Currency: order.currency,
        InvoiceId: order.id,
        Description: `Ticket: ${order.event.title}`,
        AccountId: order.buyerEmail,
        JsonData: JSON.stringify({
          orderId: order.id,
          eventId: order.eventId,
        }),
      },
      {
        auth: {
          username: process.env.CLOUDPAYMENTS_PUBLIC_ID,
          password: process.env.CLOUDPAYMENTS_API_SECRET,
        },
      },
    );

    return response.data;
  }
}
```

### Payment Orchestrator (единый сервис)

```typescript
@Injectable()
export class PaymentOrchestratorService {
  constructor(
    private solPay: SolPayService,
    private kaspiPay: KaspiPayService,
    private stripePay: StripePayService,
    private cloudPay: CloudPaymentsService,
    private mintService: MintService,
    private prisma: PrismaService,
  ) {}

  async createOrder(dto: CreatePurchaseDto): Promise<OrderResponse> {
    // 1. Проверить наличие билетов (atomic)
    const available = await this.checkAvailability(dto);
    if (!available) throw new ConflictException('Sold out');

    // 2. Резервировать место (minted_count + 1, с rollback через TTL)
    const reservation = await this.reserve(dto);

    // 3. Создать order
    const order = await this.prisma.order.create({
      data: {
        eventId: dto.eventId,
        ticketTypeId: dto.ticketTypeId,
        quantity: dto.quantity,
        seat: dto.seat,
        buyerWallet: dto.buyerWallet,
        buyerEmail: dto.buyerEmail,
        buyerPhone: dto.buyerPhone,
        paymentMethod: dto.paymentMethod,
        priceSol: available.priceSol,
        priceFiat: available.priceFiat,
        currency: available.currency,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 min
        status: 'pending',
      },
    });

    // 4. Инициировать оплату
    const paymentData = await this.initiatePayment(order);

    return { orderId: order.id, expiresAt: order.expiresAt, payment: paymentData };
  }

  private async initiatePayment(order: Order) {
    switch (order.paymentMethod) {
      case 'sol':
        return this.solPay.createPaymentRequest(order);
      case 'kaspi':
        return this.kaspiPay.createPayment(order);
      case 'stripe':
        return this.stripePay.createPaymentIntent(order);
      case 'cloudpayments':
        return this.cloudPay.createPayment(order);
    }
  }

  /** Вызывается webhook'ом или confirm-sol */
  async handlePaymentConfirmed(orderId: string, paymentDetails: any): Promise<void> {
    const order = await this.prisma.order.update({
      where: { id: orderId },
      data: { paymentStatus: 'paid', paidAt: new Date() },
    });

    // Auto-mint NFT
    await this.mintService.mintForOrder(order);
  }
}
```

### Reservation + Expiry (защита от overselling)

```typescript
// При создании заказа: резервируем slot
async reserve(dto: CreatePurchaseDto): Promise<void> {
  const updated = await this.prisma.$executeRaw`
    UPDATE ticket_types 
    SET minted_count = minted_count + ${dto.quantity}
    WHERE id = ${dto.ticketTypeId} 
      AND (max_supply IS NULL OR minted_count + ${dto.quantity} <= max_supply)
    RETURNING minted_count
  `;
  if (updated === 0) throw new ConflictException('Sold out');
}

// Cron: отменить expired orders и вернуть slots + разблокировать места
@Cron('*/30 * * * * *') // каждые 30 сек
async expireOrders(): Promise<void> {
  const expired = await this.prisma.order.findMany({
    where: { status: 'pending', expiresAt: { lt: new Date() } },
  });

  for (const order of expired) {
    await this.prisma.$transaction(async (tx) => {
      // 1. Вернуть reserved slot
      await tx.$executeRaw`
        UPDATE ticket_types 
        SET minted_count = minted_count - ${order.quantity}
        WHERE id = ${order.ticketTypeId}
      `;

      // 2. Разблокировать место (если seatmap event)
      if (order.seatId) {
        await tx.eventSeat.update({
          where: { id: order.seatId },
          data: { status: 'available', lockedBy: null, lockedUntil: null },
        });
        // Redis: DEL seat:{eventId}:{seatId}
        await this.redis.del(`seat:${order.eventId}:${order.seatId}`);
        // WebSocket broadcast: seat_unlocked
        this.seatGateway.emitSeatUnlocked(order.eventId, order.seatId);
      }

      // 3. Отметить order как expired
      await tx.order.update({
        where: { id: order.id },
        data: { status: 'expired' },
      });
    });
  }
}
```

> **Инвариант:** `minted_count` rollback и `event_seats.status` unlock всегда происходят в одной DB-транзакции. При ошибке — rollback обоих операций.

---

## Часть 2: Secondary Market (перепродажа)

### Архитектурное решение

| Аспект | Решение |
|--------|---------|
| Где marketplace | Off-chain (DB), NFT transfer — on-chain |
| Escrow | Off-chain escrow (backend холдит до подтверждения покупателя) |
| Royalty | Программируемый % для организатора при каждой перепродаже |
| Price ceiling | Конфигурируется организатором: max price = X × original price |
| Кто может продавать | Только текущий owner (проверяется on-chain) |

### Модель данных

```sql
-- Листинги на вторичном рынке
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
  expires_at      TIMESTAMPTZ,                   -- авто-экспирация листинга
  
  -- Buyer (заполняется при покупке)
  buyer_wallet    VARCHAR(44),
  buyer_email     VARCHAR(255),
  sold_at         TIMESTAMPTZ,
  
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_listings_ticket ON listings(ticket_id);
CREATE INDEX idx_listings_status ON listings(status);

-- Настройки перепродажи (per event)
CREATE TABLE resale_policies (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          UUID UNIQUE NOT NULL REFERENCES events(id),
  resale_enabled    BOOLEAN DEFAULT false,          -- разрешена ли перепродажа
  royalty_percent   DECIMAL(5, 2) DEFAULT 10.00,    -- % организатору (0-50)
  max_price_mul     DECIMAL(5, 2) DEFAULT 1.50,     -- max цена = original × multiplier
  min_price_mul     DECIMAL(5, 2) DEFAULT 0.50,     -- min цена (защита от демпинга)
  platform_fee_pct  DECIMAL(5, 2) DEFAULT 2.50,     -- комиссия платформы
  created_at        TIMESTAMPTZ DEFAULT NOW()
);
```

### Resale Flow — SOL

```
Продавец            Backend              Solana              Покупатель
    │                 │                    │                      │
    │── List ticket ─▶│                    │                      │
    │  {price, ttl}   │── verify owner ───▶│                      │
    │                 │◀── confirmed ──────│                      │
    │                 │── create listing ──│                      │
    │◀── listingId ───│                    │                      │
    │                 │                    │                      │
    │                 │                    │    ┌── Browse ───────│
    │                 │                    │    │  listings       │
    │                 │◀───────────────────│────┘                 │
    │                 │                    │                      │
    │                 │                    │    ┌── Buy listing ─│
    │                 │◀───────────────────│────┘ {listingId,    │
    │                 │                    │      paymentMethod}  │
    │                 │                    │                      │
    │                 │── transfer NFT ───▶│                      │
    │                 │   (seller → buyer) │                      │
    │                 │                    │                      │
    │                 │── distribute ──────│                      │
    │                 │   funds:           │                      │
    │                 │   seller: 87.5%    │                      │
    │                 │   organizer: 10%   │                      │
    │                 │   platform: 2.5%   │                      │
    │                 │                    │                      │
```

### API Endpoints — Marketplace

#### `POST /marketplace/listings`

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

**Backend верификация:**
1. ✅ Caller == ticket owner (JWT wallet == ticket.owner_wallet)
2. ✅ On-chain: verify NFT ownership (optional, для надёжности)
3. ✅ Ticket is `active` (не `used`, не `revoked`)
4. ✅ Ticket type is `transferable`
5. ✅ Event resale_policy.resale_enabled == true
6. ✅ Price within ceiling: `min_price_mul × original ≤ price ≤ max_price_mul × original`
7. ✅ No existing active listing for this ticket

#### `GET /marketplace/events/:eventId/listings`

Список доступных билетов для ивента.

```json
{
  "data": [
    {
      "id": "listing-uuid",
      "ticket": { "type": "VIP", "seat": "B5" },
      "priceSol": 0.8,
      "priceFiat": 8000,
      "currency": "KZT",
      "sellerRating": 4.8,
      "expiresAt": "2026-06-14T18:00:00Z"
    }
  ]
}
```

#### `POST /marketplace/listings/:id/buy`

Купить билет со вторичного рынка.

```json
{
  "paymentMethod": "sol",
  "buyerWallet": "BvZpFPgREzmYXCFQj3Ag6ogfJBF9dDrmagxLyFqBhWuP"
}
```

#### `DELETE /marketplace/listings/:id`

Отменить листинг (только seller).

### Распределение средств при перепродаже

```typescript
interface ResaleDistribution {
  sellerAmount: number;
  organizerRoyalty: number;
  platformFee: number;
  totalPrice: number;
}

function calculateDistribution(
  salePrice: number,
  policy: ResalePolicy,
): ResaleDistribution {
  const organizerRoyalty = salePrice * (policy.royaltyPercent / 100);
  const platformFee = salePrice * (policy.platformFeePct / 100);
  const sellerAmount = salePrice - organizerRoyalty - platformFee;

  return { sellerAmount, organizerRoyalty, platformFee, totalPrice: salePrice };
}

// Пример: VIP билет перепродан за 2 SOL
// policy: royalty = 10%, platform = 2.5%
// → seller: 1.75 SOL (87.5%)
// → organizer: 0.2 SOL (10%)  
// → platform: 0.05 SOL (2.5%)
```

### NFT Transfer при перепродаже

```typescript
async function transferTicket(
  mintAddress: PublicKey,
  fromWallet: PublicKey,      // seller (custodial или real)
  toWallet: PublicKey,        // buyer
  authorityKeypair: Keypair,  // backend authority (для custodial)
): Promise<string> {
  const fromAta = getAssociatedTokenAddressSync(mintAddress, fromWallet);
  const toAta = getAssociatedTokenAddressSync(mintAddress, toWallet);

  const tx = new Transaction().add(
    // Создать ATA для покупателя (если нет)
    createAssociatedTokenAccountInstruction(
      authorityKeypair.publicKey, toAta, toWallet, mintAddress,
    ),
    // Transfer NFT
    createTransferInstruction(fromAta, toAta, fromWallet, 1),
  );

  const sig = await sendAndConfirmTransaction(connection, tx, [authorityKeypair]);
  
  // Обновить owner в БД
  await prisma.ticket.update({
    where: { mintAddress: mintAddress.toBase58() },
    data: { ownerWallet: toWallet.toBase58() },
  });

  return sig;
}
```

### Price Ceiling — защита от спекуляции

```typescript
function validateListingPrice(
  askPrice: number,
  originalPrice: number,
  policy: ResalePolicy,
): { valid: boolean; reason?: string } {
  const maxPrice = originalPrice * policy.maxPriceMul;
  const minPrice = originalPrice * policy.minPriceMul;

  if (askPrice > maxPrice) {
    return {
      valid: false,
      reason: `Max resale price: ${maxPrice} (${policy.maxPriceMul}× of original ${originalPrice})`,
    };
  }
  
  if (askPrice < minPrice) {
    return {
      valid: false,
      reason: `Min resale price: ${minPrice} (${policy.minPriceMul}× of original ${originalPrice})`,
    };
  }
  
  return { valid: true };
}
```

---

## Environment Variables (новые)

```bash
# === Payment: Solana ===
TREASURY_WALLET_ADDRESS=<base58 pubkey>      # куда приходят SOL-платежи
TREASURY_PRIVATE_KEY=<base58 keypair>         # для перевода при resale payout

# === Payment: Kaspi ===
KASPI_MERCHANT_ID=<merchant_id>
KASPI_API_KEY=<api_key>
KASPI_WEBHOOK_SECRET=<hmac_secret>

# === Payment: Stripe ===
STRIPE_SECRET_KEY=sk_live_...
STRIPE_PUBLISHABLE_KEY=pk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

# === Payment: CloudPayments ===
CLOUDPAYMENTS_PUBLIC_ID=pk_...
CLOUDPAYMENTS_API_SECRET=<secret>

# === Marketplace ===
PLATFORM_FEE_PERCENT=2.5                     # комиссия платформы при перепродаже
```

---

## Публичная страница ивента

```
┌──────────────────────────────────────────────────────┐
│                                                      │
│  🎵 DevConf Almaty 2026                              │
│  15 июня 2026 · Almaty Arena                         │
│                                                      │
│  ┌────────────────────────────────────────────────┐  │
│  │                                                │  │
│  │   [Фото/баннер мероприятия]                    │  │
│  │                                                │  │
│  └────────────────────────────────────────────────┘  │
│                                                      │
│  Выберите тип билета:                                │
│                                                      │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │
│  │  Standard   │  │    VIP      │  │  Backstage  │  │
│  │  5,000 ₸    │  │  20,000 ₸   │  │  50,000 ₸   │  │
│  │  0.5 SOL    │  │  2 SOL      │  │  5 SOL      │  │
│  │  180/200    │  │  45/50      │  │  10/10      │  │
│  │ [Купить →]  │  │ [Купить →]  │  │  Sold Out   │  │
│  └─────────────┘  └─────────────┘  └─────────────┘  │
│                                                      │
│  💳 Способ оплаты:                                   │
│  ○ Kaspi QR  ○ Банковская карта  ○ SOL               │
│                                                      │
│  📧 Email: [____________]                            │
│  📱 Телефон: [____________]  (необязательно)         │
│                                                      │
│           [ Перейти к оплате → ]                     │
│                                                      │
│  ─────────────────────────────────────────────────── │
│                                                      │
│  🔄 Вторичный рынок (3 билета):                      │
│  ┌────────────────────────────────────────────────┐  │
│  │  VIP · Место B5 · 18,000 ₸ (1.8 SOL) [Купить]│  │
│  │  Standard · GA · 4,500 ₸ (0.45 SOL)  [Купить]│  │
│  │  Standard · GA · 5,000 ₸ (0.5 SOL)   [Купить]│  │
│  └────────────────────────────────────────────────┘  │
│                                                      │
└──────────────────────────────────────────────────────┘
```

---

## Refund Flow

### Fiat Refund (при отмене ивента)

```typescript
async function processRefund(order: Order): Promise<void> {
  switch (order.paymentMethod) {
    case 'stripe':
      await stripe.refunds.create({ payment_intent: order.paymentId });
      break;
    case 'kaspi':
      await kaspiApi.refund({ transactionId: order.paymentId, amount: order.priceFiat });
      break;
    case 'cloudpayments':
      await cloudApi.refund({ transactionId: order.paymentId });
      break;
    case 'sol':
      // SOL refund: transfer from treasury back to buyer
      await solPay.transferSol(
        treasuryKeypair,
        new PublicKey(order.buyerWallet),
        order.priceSol,
      );
      break;
  }

  await prisma.order.update({
    where: { id: order.id },
    data: { paymentStatus: 'refunded', status: 'cancelled' },
  });
}
```

### При отмене мероприятия

```
POST /events/:id/cancel
  → Все active tickets → revoked
  → Все completed orders для этого event → batch refund
  → Все active listings → cancelled
  → Уведомления участникам
```

---

## Монетизация и Settlement

### Модель комиссий

| Источник | Кто платит | Размер | Описание |
|----------|-----------|--------|----------|
| Service fee | Покупатель | 5-8% от цены билета | Основной доход платформы |
| Resale commission | Продавец | 10% от суммы сделки | При перепродаже на marketplace |
| Payment processing | Pass-through | 1.5-3% | Комиссия Stripe/Kaspi, перекладывается на покупателя |

### Расчет цены для покупателя

```typescript
interface PriceBreakdown {
  ticketPrice:     number;  // Цена организатора
  serviceFee:      number;  // ticketPrice * SERVICE_FEE_RATE
  paymentFee:      number;  // (ticketPrice + serviceFee) * PAYMENT_FEE_RATE
  total:           number;  // ticketPrice + serviceFee + paymentFee
}

const SERVICE_FEE_RATE = 0.05;  // 5% -- configurable per event tier

function calculatePrice(ticketPrice: number, paymentMethod: string): PriceBreakdown {
  const serviceFee = Math.ceil(ticketPrice * SERVICE_FEE_RATE);
  const subtotal = ticketPrice + serviceFee;
  const paymentFee = paymentMethod === 'sol' ? 0 : Math.ceil(subtotal * 0.025);
  return {
    ticketPrice,
    serviceFee,
    paymentFee,
    total: subtotal + paymentFee,
  };
}
```

### Settlement Flow (выплаты организаторам)

> **Принцип: оффлайн-выплата.** Система только рассчитывает сумму к выплате и формирует
> запись settlement. Реальный перевод денег выполняет админ/бухгалтер во внешней системе
> (банк, Kaspi Business, Stripe Dashboard и т.д.), после чего отмечает выплату в админке.

```
Покупатель платит total (ticketPrice + serviceFee + paymentFee)
    |
    v
Средства поступают на platform account (расчётный счёт / Kaspi Business)
    |
    v
Система рассчитывает split:
  - ticketPrice      -> organizer settlement (pending)
  - serviceFee       -> platform revenue
  - paymentFee       -> payment provider
    |
    v
Cron 02:00: event.endDate < NOW() - 3d AND no settlement → auto-create (pending)
    |
    v
Админ ревьюит → approved
    |
    v
Бухгалтер переводит деньги во внешней системе → отмечает paid + payoutReference
```

### Жизненный цикл Settlement

| Статус | Кто меняет | Действие |
|--------|-----------|----------|
| `pending` | **Cron / система** | Автоматический расчёт после T+3 от окончания ивента |
| `approved` | **Админ** | Ревью цифр, подтверждение к выплате |
| `paid` | **Админ / бухгалтер** | Деньги отправлены во внешней системе, ввод payoutReference |
| `failed` | **Админ** | Выплата не прошла (неверные реквизиты и т.п.) — с комментарием |

### Таблица settlement

```sql
CREATE TABLE settlements (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id      UUID NOT NULL REFERENCES users(id),
  event_id          UUID REFERENCES events(id),        -- null для агрегированных выплат
  
  -- Суммы
  gross_amount      DECIMAL(12, 2) NOT NULL,            -- сумма всех ticketPrice
  platform_fee      DECIMAL(12, 2) NOT NULL,            -- сумма всех serviceFee
  net_amount        DECIMAL(12, 2) NOT NULL,            -- gross - platform_fee
  currency          VARCHAR(3) DEFAULT 'KZT',
  
  -- Статус
  status            VARCHAR(20) DEFAULT 'pending',      -- pending | approved | paid | failed
  payout_method     VARCHAR(20),                        -- 'bank_transfer' | 'kaspi_business' | etc.
  payout_reference  VARCHAR(255),                       -- внешний ID платёжки (вводит админ)
  note              TEXT,                               -- комментарий (причина failed и т.д.)
  
  -- Период
  period_start      TIMESTAMPTZ,
  period_end        TIMESTAMPTZ,
  paid_at           TIMESTAMPTZ,
  
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_settlements_organizer ON settlements(organizer_id);
CREATE INDEX idx_settlements_status ON settlements(status);
```

### Payout Policy

- **T+3:** расчёт settlement для организаторов с историей (более 3 успешных мероприятий)
- **T+7:** расчёт settlement для новых организаторов
- **Hold:** при диспутах или подозрительной активности — ручная проверка, остаётся в `pending`
- **Минимальная выплата:** 5 000 KZT / $10 USD
- **Refund window:** 72 часа после мероприятия (организатор несёт ответственность)
- **Email-уведомления:** `settlement-paid.hbs` при переходе в `paid`
