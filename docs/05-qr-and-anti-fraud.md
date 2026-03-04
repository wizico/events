# 5. QR Format & Anti-Fraud

## Принцип: "QR — не ссылка, а подписанный документ"

Ключевое отличие от обычных систем билетов: QR-код содержит **криптографически подписанный payload**, а не просто URL с ID. Это делает подделку билета математически невозможной без приватного ключа организатора.

---

## QR Payload Structure

### Формат

QR-код содержит Base64-encoded JSON:

```
QR Content: base64(JSON payload)
```

### Payload Schema

```typescript
interface TicketQRPayload {
  /** Версия формата */
  v: 1;
  
  /** Event ID */
  eid: string;
  
  /** Ticket ID */
  tid: string;
  
  /** NFT Mint Address */
  mint: string;
  
  /** Owner wallet address */
  wal: string;
  
  /** Expiration timestamp (unix seconds) */
  exp: number;
  
  /** Random nonce (prevents replay) */
  non: string;
  
  /** Ed25519 signature by gate_authority keypair */
  sig: string;
}
```

### Пример payload (до кодирования)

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

## Процесс подписания

### При генерации QR (Backend → `GET /tickets/:id/qr`)

QR генерируется **только на сервере** — клиент не имеет доступа к `gate_authority_private_key`. Attendee Wallet запрашивает свежий QR через API.

```
1. Attendee Wallet: GET /tickets/:id/qr (JWT required)
2. Backend собирает payload (без sig): eid, tid, mint, wal, exp, non
3. Сериализовать: JSON.stringify(payload) → bytes
4. Подписать: Ed25519.sign(bytes, gate_authority_private_key) → sig
5. Добавить sig в payload
6. Кодировать: base64(JSON.stringify(payloadWithSig)) → QR content
7. Вернуть: { qrPayload, expiresAt, refreshAfter }
```

```typescript
import nacl from 'tweetnacl';
import bs58 from 'bs58';

function signTicketPayload(
  payload: Omit<TicketQRPayload, 'sig'>,
  gateAuthorityKeypair: nacl.SignKeyPair
): TicketQRPayload {
  const message = Buffer.from(JSON.stringify(payload));
  const signature = nacl.sign.detached(message, gateAuthorityKeypair.secretKey);
  
  return {
    ...payload,
    sig: bs58.encode(signature),
  };
}
```

### При верификации (Gate Scanner → Verifier API)

```
1. Декодировать: base64 → JSON → payload
2. Извлечь sig, остальное = message
3. Получить gate_pubkey мероприятия из БД
4. Проверить: Ed25519.verify(message, sig, gate_pubkey)
5. Проверить exp, nonce, ownership, used status
```

```typescript
import nacl from 'tweetnacl';
import bs58 from 'bs58';

function verifyTicketPayload(
  payload: TicketQRPayload,
  gatePubkey: Uint8Array
): boolean {
  const { sig, ...message } = payload;
  const messageBytes = Buffer.from(JSON.stringify(message));
  const signatureBytes = bs58.decode(sig);
  
  return nacl.sign.detached.verify(messageBytes, signatureBytes, gatePubkey);
}
```

---

## Anti-Fraud механизмы

### 1. Однократный QR (Nonce + Expiration)

| Механизм | Описание |
|----------|----------|
| **Nonce** | Случайная строка, уникальная для каждого QR. Предотвращает replay-атаки |
| **Expiration** | QR действителен ограниченное время (обычно 5 минут). После — нужно обновить |
| **Nonce cache** | Использованные nonce хранятся в Redis/memory на время сессии |

```typescript
// Проверка nonce
const NONCE_TTL = 300; // 5 минут

async function isNonceValid(nonce: string): Promise<boolean> {
  const exists = await redis.get(`nonce:${nonce}`);
  if (exists) return false; // replay attack!
  
  await redis.setex(`nonce:${nonce}`, NONCE_TTL, '1');
  return true;
}
```

### 2. Rate Limiting

```
POST /verify — 120 req/min per gate_id
POST /verify — 10 req/min per IP (не gate)
```

При превышении лимита возвращается `429 Too Many Requests`.

### 3. Audit Log

**Каждое** сканирование записывается в `scan_logs`:
- Валидные входы
- Попытки повторного входа
- Невалидные QR
- Просроченные QR

Это позволяет:
- 📊 Анализировать пиковые нагрузки
- 🔍 Расследовать инциденты
- 📈 Собирать статистику посещаемости

### 4. Ownership Verification

Проверяем, что `wallet` в QR совпадает с `owner_wallet` в базе:

```typescript
if (payload.wal !== ticket.ownerWallet) {
  return { result: 'invalid', reason: 'Wallet mismatch' };
}
```

Опционально можно проверить on-chain владение NFT через RPC:

```typescript
import { getAccount } from '@solana/spl-token';

async function verifyOnChainOwnership(
  mintAddress: string,
  expectedOwner: string
): Promise<boolean> {
  const tokenAccount = await getAccount(connection, mintTokenAccount);
  return tokenAccount.owner.toBase58() === expectedOwner;
}
```

### 5. Re-entry Policy

Конфигурируется на уровне `TicketType.maxEntries`:

| maxEntries | Поведение |
|------------|-----------|
| `1` | Однократный вход (стандарт) |
| `3` | До 3 входов (перерывы, выход-вход) |
| `0` | Безлимитный (абонемент, фестиваль) |

Проверка:

```typescript
if (ticket.maxEntries > 0 && ticket.entryCount >= ticket.maxEntries) {
  return { result: 'used', reason: `Max entries reached (${ticket.maxEntries})` };
}
```

### 6. Offline Mode

На случай потери сети на точке входа Gate Scanner поддерживает автономную работу с конфигурируемой политикой безопасности.

#### Lifecycle

```
ONLINE                    OFFLINE                         RECONNECT
  │                          │                                │
  ├─ Initial Sync ─────────▶│                                │
  │  (full ticket list)      │                                │
  │                          ├─ Delta Sync (periodic) ───────▶│
  │                          │  (новые билеты + изменения)    │
  │                          │                                │
  │                          ├─ Verify from local cache       │
  │                          │  (policy: pessimistic/         │
  │                          │   optimistic)                  │
  │                          │                                │
  │                          ├─ Queue scan_logs locally ──────▶ Flush queue
  │                          │                                │  to server
  │                          └─ Detect conflicts ─────────────▶ Resolve
```

#### Offline Cache

```typescript
interface OfflineCache {
  eventId: string;
  gateId: string;
  /** Полный список билетов (initial sync) + delta updates */
  tickets: Map<string, OfflineTicket>;
  /** Очередь scan_logs для отправки при reconnect */
  pendingScanLogs: OfflineScanLog[];
  /** Nonce set (локально использованные) */
  usedNonces: Set<string>;
  lastSyncAt: Date;
  validUntil: Date;  // +2 часа от lastSync, после — scanner блокируется
  syncVersion: number; // для delta sync
}

interface OfflineTicket {
  ticketId: string;
  mintAddress: string;
  ownerWallet: string;
  ticketType: string;
  maxEntries: number;
  entryCount: number;       // on last sync
  localEntryCount: number;  // += 1 при каждом offline scan
  status: 'active' | 'used' | 'revoked' | 'expired';
}

interface OfflineScanLog {
  ticketId: string;
  gateId: string;
  result: 'offline_valid' | 'used' | 'invalid';
  scannedAt: Date;
  syncedAt: Date | null;   // null = ещё не отправлен
}
```

#### Offline Policy (конфигурируется per-event)

| Политика | Поведение | Когда использовать |
|----------|-----------|-------------------|
| **pessimistic** | Если `maxEntries == 1` → **отклонять** в offline. Если `maxEntries > 1` или `== 0` → пропускать. | Стадионы, концерты (строгий контроль) |
| **optimistic** | Всегда пропускать, логировать как `offline_valid` | Фестивали, open-air (мягкий контроль) |
| **block** | Не пропускать никого в offline | VIP-зоны, охраняемые объекты |

```typescript
type OfflinePolicy = 'pessimistic' | 'optimistic' | 'block';

function verifyOffline(
  ticket: OfflineTicket,
  policy: OfflinePolicy,
): OfflineScanResult {
  // Общие проверки (работают и offline)
  if (ticket.status !== 'active') {
    return { result: 'invalid', reason: `Ticket status: ${ticket.status}` };
  }

  const totalEntries = ticket.entryCount + ticket.localEntryCount;
  if (ticket.maxEntries > 0 && totalEntries >= ticket.maxEntries) {
    return { result: 'used', reason: 'Max entries reached (local count)' };
  }

  // Policy-specific
  switch (policy) {
    case 'block':
      return { result: 'blocked', reason: 'Offline entry not allowed for this event' };

    case 'pessimistic':
      if (ticket.maxEntries === 1) {
        return { result: 'blocked', reason: 'Single-entry tickets blocked in offline mode' };
      }
      // maxEntries > 1 или unlimited → пропустить
      ticket.localEntryCount++;
      return { result: 'offline_valid' };

    case 'optimistic':
      ticket.localEntryCount++;
      return { result: 'offline_valid' };
  }
}
```

#### Delta Sync

При восстановлении сети (или по периодическому интервалу, если background sync доступен):

```typescript
async function deltaSync(cache: OfflineCache): Promise<void> {
  // 1. Отправить pending scan_logs
  for (const log of cache.pendingScanLogs.filter(l => !l.syncedAt)) {
    await api.post('/scan-logs/offline', log);
    log.syncedAt = new Date();
  }

  // 2. Получить обновления билетов (delta)
  const updates = await api.get(`/events/${cache.eventId}/tickets/delta`, {
    params: { since: cache.syncVersion },
  });

  for (const ticket of updates.data) {
    cache.tickets.set(ticket.ticketId, {
      ...ticket,
      localEntryCount: 0, // сбросить локальный счётчик
    });
  }

  cache.syncVersion = updates.newVersion;
  cache.lastSyncAt = new Date();
  cache.validUntil = new Date(Date.now() + 2 * 60 * 60 * 1000); // +2h
}
```

#### Conflict Resolution (при reconnect)

Если билет был пропущен на гейте A в offline, а на гейте B онлайн уже помечен `used`:

```
Сервер получает offline scan_log для ticket X:
  ├─ ticket X.status == 'used' (уже отмечен другим гейтом) 
  │  → Конфликт! Записать в scan_logs с result = 'conflict'
  │  → Уведомить организатора (dashboard alert)
  │  → НЕ менять status (билет уже used)
  │
  └─ ticket X.status == 'active'
     → Нормальный случай, применить mark-used
```

> **Для организатора:** конфликты отображаются в Dashboard как `⚠️ Conflict` с деталями (гейт, время, offline/online). Организатор решает вручную (пропустить / связаться с участником).

---

## Схема верификации (Flowchart)

```
QR Scan
   │
   ▼
Decode Base64 → JSON
   │
   ▼
Validate sig (Ed25519)
   │ FAIL → ❌ INVALID: Bad signature
   ▼
Check exp > now
   │ FAIL → ❌ INVALID: QR expired
   ▼
Check nonce (not replayed)
   │ FAIL → ❌ INVALID: Replay detected
   ▼
Lookup ticket by tid
   │ FAIL → ❌ INVALID: Ticket not found
   ▼
Check event_id matches
   │ FAIL → ❌ INVALID: Wrong event
   ▼
Check event status == active
   │ FAIL → ❌ INVALID: Event not active
   ▼
Check ticket status == active
   │ FAIL → ❌ USED / REVOKED / EXPIRED
   ▼
Check wallet == owner_wallet
   │ FAIL → ❌ INVALID: Wallet mismatch
   ▼
Check entry_count < max_entries
   │ FAIL → ❌ USED: Max entries reached
   ▼
✅ VALID — Entry allowed
   │
   ▼
ATOMIC (in one DB transaction):
  ├─ INCREMENT entry_count
  ├─ SET status = 'used' if entry_count >= max_entries
  └─ INSERT scan_log
```

> **Критически важно:** verify + mark-used происходят в одной PostgreSQL-транзакции с `SELECT ... FOR UPDATE`. Это предотвращает race condition при нескольких гейтах.

---

## QR Refresh Strategy

Для предотвращения скриншотов и пересылки QR:

1. QR имеет **короткий TTL** (5 минут)
2. Attendee Wallet автоматически вызывает `GET /tickets/:id/qr` каждые 4 минуты
3. На экране отображается **таймер обратного отсчёта** до обновления
4. Старый QR с истёкшим `exp` отклоняется сканером

```
Attendee App: GET /tickets/:id/qr → показывает QR 
              → через 4 мин → GET /tickets/:id/qr (новый)
              Timer: "Обновление через 0:47..."
```

> **API Reference:** см. [`GET /tickets/:id/qr`](./04-api-reference.md#get-ticketsidqr)
