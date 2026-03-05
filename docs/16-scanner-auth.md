# 16. Email/Password Auth + Ролевая модель

> Замена wallet-based auth на email/password во всех приложениях.  
> Wallet auth (Phantom) остаётся как **опциональный** метод только для on-chain операций (минт, трансфер).

---

## Зачем

Текущая auth-система работает только через Phantom wallet signature. Проблемы:
- **Охранники** — нет крипто-кошелька, не могут войти в Gate Scanner
- **Организаторы** — нужен Phantom расширение, лишний барьер
- **Администраторы** — нет роли admin вообще

**Решение:** стандартная email/password авторизация с ролевой моделью.

---

## Ролевая модель

| Роль | Описание | Приложение |
|------|----------|------------|
| `admin` | Полный доступ, управление пользователями | Dashboard |
| `organizer` | Создаёт ивенты, минтит билеты, аналитика | Dashboard |
| `scanner` | Сканирует QR на входе | Gate Scanner (Expo) |

---

## Data Model

### Новая таблица: `users`

```prisma
model User {
  id           String    @id @default(uuid())
  email        String    @unique @db.VarChar(255)
  passwordHash String    @map("password_hash") @db.VarChar(255)
  displayName  String?   @map("display_name") @db.VarChar(255)
  role         String    @default("scanner") @db.VarChar(20)
  organizerId  String?   @map("organizer_id")
  walletAddress String?  @map("wallet_address") @db.VarChar(44)
  isActive     Boolean   @default(true) @map("is_active")
  lastLoginAt  DateTime? @map("last_login_at") @db.Timestamptz()
  createdAt    DateTime  @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt    DateTime  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz()

  organizer    Organizer? @relation(fields: [organizerId], references: [id])

  @@index([email], map: "idx_users_email")
  @@index([organizerId], map: "idx_users_organizer")
  @@map("users")
}
```

**Связь с Organizer:**
- `admin` — `organizerId: null` (видит всё)
- `organizer` — `organizerId` ссылается на свою запись в `organizers`
- `scanner` — `organizerId` ссылается на организатора, чьи ивенты можно сканировать

Добавить `users User[]` relation в модель `Organizer`.

---

## API Endpoints

### POST /auth/email-login

```typescript
// Request
{ "email": "org@example.com", "password": "securepassword123" }

// Response 200
{
  "accessToken": "eyJ...",
  "expiresIn": 86400,
  "user": {
    "id": "uuid",
    "email": "org@example.com",
    "displayName": "Иван",
    "role": "organizer",
    "organizerId": "uuid"
  }
}
```

### POST /auth/register (первичная регистрация, только в dev или для admin)

```typescript
// Request
{
  "email": "org@example.com",
  "password": "securepassword123",
  "displayName": "Иван Петров",
  "role": "organizer"
}
```

### CRUD /users (protected, organizer/admin)

| Method | Endpoint | Кто может | Назначение |
|--------|----------|-----------|------------|
| `POST /users` | organizer, admin | Создать scanner-пользователя |
| `GET /users` | organizer, admin | Список пользователей |
| `DELETE /users/:id` | organizer, admin | Деактивировать |

---

## JWT Payload (расширенный)

```typescript
export interface JwtPayload {
  organizerId: string;
  wallet: string;        // '' для email-login
  userId?: string;       // ID из таблицы users
  role?: 'organizer' | 'scanner' | 'attendee' | 'admin';
  ticketId?: string;     // attendee-only
}
```

Обратная совместимость: wallet-based логин и token-login продолжают работать.

---

## Безопасность

| Аспект | Реализация |
|--------|------------|
| Хеширование | bcrypt (12 rounds) |
| Валидация пароля | Min 8 chars |
| Brute-force | Rate limit: 5 попыток/мин per email |
| Scope scanner | Только `GET /events` (своего орг.) + `POST /verify` |

---

## RolesGuard

```typescript
@Roles('organizer', 'admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Post('mint')
async mint() { }
```

---

## Scope: что видит каждая роль

| Endpoint | admin | organizer | scanner |
|----------|-------|-----------|---------|
| `POST /auth/email-login` | ✅ | ✅ | ✅ |
| `GET /events` | все | свои | своего орг. |
| `POST /events` | ✅ | ✅ | ❌ |
| `POST /tickets/mint` | ✅ | ✅ | ❌ |
| `POST /verify` | ✅ | ✅ | ✅ |
| `POST /users` | ✅ | ✅ | ❌ |
| `GET /users` | ✅ | свои | ❌ |

---

## Что меняется в приложениях

### Admin Dashboard (Next.js)
- **Удалить:** Solana wallet adapter, `@solana/wallet-adapter-*`, Phantom/Solflare
- **Новый AuthProvider:** email/password → `POST /auth/email-login` → JWT в localStorage
- **Новый AuthGate:** форма email + password вместо WalletMultiButton
- **AppShell:** убрать ConnectionProvider/WalletProvider, оставить AuthProvider
- **Header:** показать `user.displayName + role` вместо wallet address
- **Sidebar footer:** убрать wallet info и "Devnet" badge

### Gate Scanner (Expo)
- **LoginScreen:** email + password вместо wallet address
- **api.ts:** функция `emailLogin(email, password)`

### Wallet auth (опционально)
Wallet auth остаётся доступным через `POST /auth/login` для будущих on-chain операций, но **не является основным** методом входа.

---

## Seed: начальные пользователи

При первом запуске или миграции — создать через seed-скрипт:

```typescript
// prisma/seed.ts
const admin = await prisma.user.upsert({
  where: { email: 'admin@ticketing.local' },
  update: {},
  create: {
    email: 'admin@ticketing.local',
    passwordHash: await bcrypt.hash('admin123', 12),
    displayName: 'Admin',
    role: 'admin',
  },
});
```
