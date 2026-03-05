# 2. Architecture

## Общая схема системы

```
┌─────────────────────────────────────────────────────────────────────┐
│                        SOLANA BLOCKCHAIN                            │
│  ┌──────────┐  ┌──────────────────────────────────────────────┐    │
│  │ NFT Mint │  │  Metaplex Token Metadata                     │    │
│  │ Program  │  │  eventId, ticketType, seat, issuer, ...      │    │
│  └──────────┘  └──────────────────────────────────────────────┘    │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                 ┌───────────┴───────────┐
                 │   Verifier API        │
                 │   (NestJS/Node)       │
                 │                       │  WebSocket
                 │  • POST /verify       │◄═══════════╗
                 │  • GET  /tickets/qr   │            ║
                 │  • CRUD /events       │            ║
                 │  • POST /tickets/mint │            ║
                 │  • POST /purchase     │            ║
                 │  • CRUD /venues       │            ║
                 │  • WS /live           │════════════╝
                 └───────┬───────────────┘
                         │
        ┌────────────────┼────────────────────┐
        │                │                    │
  ┌─────▼──────┐  ┌──────▼──────┐  ┌─────────▼───────┐
  │  Primary   │  │  Organizer  │  │   Gate Scanner   │
  │  Market    │  │  Dashboard  │  │   (Expo RN)      │
  │(Next.js SSR│  │  (Next.js)  │  └─────────────────┘
  │  frontend/)│  │  (admin/)   │
  └────┬───────┘  └─────────────┘
       │
   Покупатели +
   Личный кабинет
   (мои билеты, QR)
```

> **Primary Market (`frontend/`)** — основная точка входа пользователей. Афиша, покупка, **личный кабинет** (мои билеты, QR-код, история заказов). Заменяет отдельный проект `attendee-wallet/`. Next.js SSR, спецификация в [17-frontend-primary-market.md](./17-frontend-primary-market.md).

## Подход: NFT + Off-chain Usage (MVP)

Для MVP используем **NFT + off-chain operations** — это быстрее, дешевле и достаточно для реальной эксплуатации.

### On-chain (Solana)

| Компонент | Описание |
|-----------|----------|
| **NFT Mint** | Каждый билет = уникальный NFT (Metaplex Token Standard) |
| **Metadata** | `eventId`, `ticketType`, `seat` (optional), `issuer`, `issuedAt` |
| **Transfer restrictions** | Опциональные soulbound-like ограничения через delegate/freeze |

### Off-chain (PostgreSQL + Verifier API)

| Компонент | Описание |
|-----------|----------|
| **Events Table** | Мастер-данные мероприятий |
| **Tickets Table** | Связь mint_address ↔ event, статус `used`, entry_count |
| **Scan Log** | Аудит: кто, когда, где сканировал, результат |

### Почему off-chain для `used`?

- ⚡ **Скорость** — ответ за ~50ms vs 400ms+ для on-chain транзакции
- 💰 **Стоимость** — $0 за off-chain запись vs $0.00025+ за транзакцию
- 🔄 **Откат** — можно отменить сканирование при ошибке (re-entry)
- 📊 **Аналитика** — SQL-запросы по scan logs без RPC-вызовов
- 🔒 **Атомарность** — `SELECT ... FOR UPDATE` в одной DB-транзакции (verify + mark-used)

## On-chain `markUsed` (Roadmap — Фаза 4)

```
Instruction: markUsed(ticket_mint_address)
  → Checks: owner == signer || signer == gate_authority
  → Writes: used = true, used_at = clock.unix_timestamp
  → Emits: TicketUsed { mint, gate, timestamp }
```

**Когда переходить:**
- Нужна доказуемость использования (юридические требования)
- Интеграция с DeFi-протоколами (staking использованных билетов)
- Требуется trustless верификация без центрального сервера

## Стек технологий

| Компонент | Технология | Обоснование |
|-----------|------------|-------------|
| Blockchain | Solana (devnet → mainnet) | Скорость, стоимость, экосистема NFT |
| NFT Standard | Metaplex Token Metadata | Де-факто стандарт для Solana NFT |
| Backend | NestJS + TypeScript | Типизация, модульность, экосистема |
| Database | PostgreSQL | Надёжность, транзакции, JSONB-поддержка |
| Organizer Dashboard | Next.js + React | SSR, быстрый старт, деплой на Vercel |
| **Primary Market** | **Next.js 15 (App Router) + SSR** | **SEO, высокая нагрузка, ISR, Server Components** |
| Gate Scanner | Expo (React Native) | Камера, offline mode, sound/haptic |
| Attendee Wallet → ЛК | **Внутри frontend/** | Личный кабинет (мои билеты, QR) — больше не отдельный проект |
| Live Updates | WebSocket (Socket.IO) | Real-time scan events на dashboard |
| SDK | `@solana/web3.js`, `@metaplex-foundation/js` | Официальные SDK |
| QR | `qrcode`, `react-native-camera` | Генерация и чтение QR-кодов |
| Crypto | `tweetnacl` (Ed25519) | Подпись и верификация QR payload |

## Поддержка пользователей без крипто-кошельков

> **Проблема:** в Казахстане ~0.1% населения имеют крипто-кошельки. Целевая аудитория (кружки, спорт, музеи) ≠ крипто-энтузиасты.

### Custodial Wallet (MVP)

Для участников **без Phantom/Solflare** Backend создаёт custodial-кошелёк:

```
1. Организатор минтит билет на email/телефон участника
2. Backend генерирует Solana keypair (Ed25519)
3. Private key шифруется AES-256-GCM (см. ниже) и сохраняется в БД
4. NFT минтится на custodial wallet
5. Участник получает ссылку по email/SMS → открывает Личный кабинет (`/my/tickets/:id`) → видит QR
6. Frontend запрашивает QR у backend (по auth token из ссылки)
```

#### Шифрование custodial ключей

**Алгоритм:** AES-256-GCM (authenticated encryption)

```
MASTER_ENCRYPTION_KEY=<64 hex chars>  # .env, 256-bit ключ
```

**Key derivation** (для изоляции ключей между кошельками):

```typescript
import { createCipheriv, createDecipheriv, randomBytes, createHmac } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;   // GCM стандарт
const TAG_LENGTH = 16;  // auth tag

/**
 * Derive per-wallet encryption key from master key + wallet ID.
 * Это гарантирует, что даже при утечке одного зашифрованного ключа,
 * дешифровать другие без master key невозможно.
 */
function deriveKey(masterKey: Buffer, walletId: string): Buffer {
  return createHmac('sha256', masterKey)
    .update(`custodial:${walletId}`)
    .digest(); // 32 bytes = 256 bit
}

function encryptPrivateKey(
  privateKey: Uint8Array,
  masterKey: Buffer,
  walletId: string,
): { encrypted: Buffer; iv: Buffer; tag: Buffer } {
  const derivedKey = deriveKey(masterKey, walletId);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, derivedKey, iv, { authTagLength: TAG_LENGTH });
  
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(privateKey)),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return { encrypted, iv, tag };
}

function decryptPrivateKey(
  encrypted: Buffer,
  iv: Buffer,
  tag: Buffer,
  masterKey: Buffer,
  walletId: string,
): Uint8Array {
  const derivedKey = deriveKey(masterKey, walletId);
  const decipher = createDecipheriv(ALGORITHM, derivedKey, iv, { authTagLength: TAG_LENGTH });
  decipher.setAuthTag(tag);

  return new Uint8Array(Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]));
}
```

**Storage** (таблица `custodial_wallets`):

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

-- Private key НИКОГДА не выдаётся клиенту напрямую.
-- Backend расшифровывает ключ только для:
-- 1. Минта NFT (подпись транзакции)
-- 2. Опционального transfer-to-self (если участник хочет перевести NFT на свой кошелёк)
```

**Правила безопасности:**
- `MASTER_ENCRYPTION_KEY` хранится **только** в `.env` (MVP) или KMS/Vault (production)
- Private key расшифровывается **только в памяти**, никогда не пишется на диск в plain text
- При `transfer-to-self` encrypted_key **удаляется** из БД (zero-knowledge после transfer)
- Ротация: при смене `MASTER_ENCRYPTION_KEY` — batch re-encrypt всех активных custodial wallets

> **Production upgrade:** заменить `MASTER_ENCRYPTION_KEY` из `.env` на AWS KMS `Encrypt`/`Decrypt` API. Код изменяется минимально — только `deriveKey()` вызывает KMS вместо локального HMAC.

### Self-custody (для крипто-пользователей)

```
1. Участник подключает свой Phantom/Solflare
2. Организатор минтит NFT напрямую на wallet address участника
3. Личный кабинет (`/my/tickets`) читает NFT из кошелька, запрашивает подписанный QR у backend
```

### Flow выбора

```
Организатор минтит билет:
  ├─ Ввёл wallet address → self-custody
  └─ Ввёл email/телефон → custodial wallet (backend создаёт keypair)
```

## Gate Authority — управление ключами

### MVP: Единый ключ на инстанс

```
GATE_AUTHORITY_PRIVATE_KEY=<base58 keypair>  # из .env
```

- Один Ed25519 keypair для подписи всех QR
- `gate_pubkey` в таблице `events` = публичная часть этого ключа
- **Компромисс:** проще, но ротация = рестарт сервера

### Production: Per-event ключи (Фаза 4)

```
1. При POST /events Backend генерирует Ed25519 keypair
2. Private key шифруется (AES-256-GCM, мастер-ключ из AWS KMS / Vault)
3. Encrypted private key хранится в таблице events.gate_private_key_enc
4. Public key записывается в events.gate_pubkey
5. При генерации QR: расшифровка + подпись
```

Преимущества:
- Компрометация одного ивента не затрагивает другие
- Автоматическая ротация при необходимости
- Audit trail по использованию ключей

## Сетевой режим

```bash
# .env
SOLANA_NETWORK=devnet          # devnet | mainnet-beta
SOLANA_RPC_URL=https://api.devnet.solana.com
```

Все модули читают `SOLANA_NETWORK` и переключаются автоматически. На mainnet используется dedicated RPC (Helius / QuickNode).

## Безопасность

- **Wallet Adapter** — организатор подключает Phantom/Solflare, все транзакции подписываются на стороне клиента
- **JWT auth** — Verifier API защищён JWT-токенами, auto-upsert организатора при первом входе
- **Gate Authority** — Ed25519 keypair для подписания QR-payload
- **Atomic Verify** — verify + mark-used в одной DB-транзакции (SELECT ... FOR UPDATE)
- **Rate Limiting** — 120 req/min per gate_id на /verify, 10 req/min per IP для остальных
- **Nonce + Expiration** — QR действителен 5 минут, nonce предотвращает replay
- **Audit Log** — каждый scan записывается с полным контекстом (append-only)

## Критические инварианты

1. **Verify + mark-used = одна транзакция.** Никогда не разделять на два запроса — это создаёт race condition при нескольких гейтах.
2. **minted_count инкрементируется атомарно.** `UPDATE ... WHERE minted_count < max_supply RETURNING` предотвращает overselling.
3. **QR payload подписан сервером.** Клиент не может сгенерировать валидный QR без private key.
4. **Scan logs — append-only.** Никакие записи не удаляются и не модифицируются.
