# 8. Quickstart — Запуск за 15 минут

## Предварительные требования

| Инструмент | Версия | Установка |
|------------|--------|-----------|
| Node.js | ≥ 18 | [nodejs.org](https://nodejs.org) |
| npm | ≥ 9 | Поставляется с Node.js |
| PostgreSQL | ≥ 15 | Docker или [Neon](https://neon.tech) |
| Solana CLI | latest | `sh -c "$(curl -sSfL https://release.solana.com/stable/install)"` |
| Phantom Wallet | latest | [phantom.app](https://phantom.app) |

---

## Шаг 1: Клонировать репозиторий (1 мин)

```bash
git clone https://github.com/your-org/crypto-ticketing.git
cd crypto-ticketing
```

## Шаг 2: Настроить Solana (2 мин)

```bash
# Переключиться на devnet
solana config set --url https://api.devnet.solana.com

# Создать или импортировать кошелёк
solana-keygen new --outfile ~/.config/solana/ticketing-keypair.json

# Пополнить кошелёк (devnet SOL — бесплатно)
solana airdrop 2

# Проверить баланс
solana balance
# Ожидаемый результат: 2 SOL
```

## Шаг 3: Настроить базу данных (2 мин)

### Вариант A: Docker (локально)

```bash
docker run -d \
  --name ticketing-db \
  -e POSTGRES_DB=ticketing \
  -e POSTGRES_USER=ticketing_user \
  -e POSTGRES_PASSWORD=ticketing_pass \
  -p 5432:5432 \
  postgres:16-alpine
```

### Вариант B: Neon (облако, быстрее)

1. Зайти на [neon.tech](https://neon.tech)
2. Создать проект → получить connection string

## Шаг 4: Настроить Backend (3 мин)

```bash
cd backend

# Установить зависимости
npm install

# Скопировать и заполнить .env
cp .env.example .env
```

Отредактировать `.env`:

```bash
DATABASE_URL=postgresql://ticketing_user:ticketing_pass@localhost:5432/ticketing
JWT_SECRET=my-dev-secret-change-in-production
SOLANA_NETWORK=devnet
SOLANA_RPC_URL=https://api.devnet.solana.com
GATE_AUTHORITY_PRIVATE_KEY=<вставить base58 из шага 2>
MASTER_ENCRYPTION_KEY=0000000000000000000000000000000000000000000000000000000000000000
PORT=3001
```

Применить миграции и запустить:

```bash
# Миграции
npx prisma migrate dev

# Запуск в dev режиме
npm run start:dev
```

Проверить: [http://localhost:3001/api/v1/health](http://localhost:3001/api/v1/health) → `{ "status": "ok" }`

## Шаг 5: Настроить Dashboard (3 мин)

```bash
cd admin

# Установить зависимости
npm install

# Скопировать и заполнить .env
cp .env.example .env.local
```

Отредактировать `.env.local`:

```bash
NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
NEXT_PUBLIC_SOLANA_NETWORK=devnet
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
```

Запустить:

```bash
npm run dev
```

Открыть: [http://localhost:3000](http://localhost:3000)

## Шаг 6: Первое демо (4 мин)

### 6.1 Подключить кошелёк

1. Открыть Dashboard → нажать "Connect Wallet"
2. Подключить Phantom (devnet)

### 6.2 Создать мероприятие

1. Нажать "Create Event"
2. Заполнить:
   - Title: `Test Event`
   - Venue: `Test Venue`
   - Date: любая будущая дата
3. Сохранить → нажать "Activate"

### 6.3 Создать тип билета

1. В мероприятии → "Add Ticket Type"
2. Заполнить:
   - Name: `Standard`
   - Price: `0.1 SOL`
   - Max Supply: `10`
3. Сохранить

### 6.4 Минтить билет

1. Нажать "Mint Ticket"
2. Ввести wallet address (свой или тестовый)
3. Подтвердить транзакцию в Phantom
4. Результат: NFT в кошельке получателя ✅

### 6.5 Проверить билет

Сначала получите QR payload:

```bash
# Получить QR payload (требуется JWT владельца)
curl -X GET http://localhost:3001/api/v1/tickets/<ticket-id>/qr \
  -H "Authorization: Bearer <jwt_token>"
```

Затем верифицируйте (атомарно: verify + mark-used в одном запросе):

```bash
curl -X POST http://localhost:3001/api/v1/verify \
  -H "Content-Type: application/json" \
  -d '{
    "payload": "<qrPayload из предыдущего шага>",
    "gateId": "test-gate"
  }'
```

Ожидаемый ответ:

```json
{
  "result": "valid",
  "ticket": { "type": "Standard" },
  "event": { "title": "Test Event" }
}
```

---

## Результат

После выполнения этих шагов у вас:

- ✅ Работающий API на `localhost:3001`
- ✅ Dashboard на `localhost:3000`
- ✅ 1 мероприятие с 10 билетами
- ✅ Возможность минтить NFT-билеты на devnet
- ✅ Верификация билетов через API

## Следующие шаги

1. [Запустить Gate Scanner](./06-user-flows.md#flow-3-верификация-на-входе-gate) (мобильное приложение)
2. [Архитектура и безопасность](./02-architecture.md) (атомарная верификация, key management)
3. [Настроить Anti-Fraud](./05-qr-and-anti-fraud.md) (подписанные QR)
4. [Деплой на production](./07-deployment.md)
