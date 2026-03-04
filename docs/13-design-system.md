# 13. Design System & UI/UX Flows

> Единая дизайн-система для всех 4 приложений: Organizer Dashboard (Next.js), Attendee Wallet (PWA), Gate Scanner (Expo), Public Event Page.

---

## Design Tokens

### Цветовая палитра

```css
:root {
  /* === Brand === */
  --color-primary:      #7C3AED;   /* violet-600 — основной акцент */
  --color-primary-light: #A78BFA;  /* violet-400 — hover / secondary */
  --color-primary-dark:  #5B21B6;  /* violet-800 — pressed */
  
  /* === Status === */
  --color-success:  #10B981;  /* emerald-500 — valid, confirmed */
  --color-danger:   #EF4444;  /* red-500 — invalid, error, revoked */
  --color-warning:  #F59E0B;  /* amber-500 — offline, pending */
  --color-info:     #3B82F6;  /* blue-500 — info, links */
  
  /* === Neutral === */
  --color-bg:          #0F172A;  /* slate-900 — main background */
  --color-bg-card:     #1E293B;  /* slate-800 — card background */
  --color-bg-elevated: #334155;  /* slate-700 — elevated surface */
  --color-border:      #475569;  /* slate-600 — borders */
  --color-text:        #F8FAFC;  /* slate-50 — primary text */
  --color-text-muted:  #94A3B8;  /* slate-400 — secondary text */
  --color-text-dim:    #64748B;  /* slate-500 — tertiary text */
  
  /* === Solana === */
  --color-solana:       #9945FF;  /* Solana brand purple */
  --color-solana-green: #14F195;  /* Solana brand green */
  
  /* === Payment Methods === */
  --color-kaspi:    #F12B2B;  /* Kaspi brand red */
  --color-stripe:   #635BFF;  /* Stripe brand purple */
  --color-sol-pay:  #9945FF;  /* SOL payment */
}
```

### Light Mode (альтернатива)

```css
[data-theme="light"] {
  --color-bg:          #F8FAFC;
  --color-bg-card:     #FFFFFF;
  --color-bg-elevated: #F1F5F9;
  --color-border:      #E2E8F0;
  --color-text:        #0F172A;
  --color-text-muted:  #64748B;
  --color-text-dim:    #94A3B8;
}
```

### Типографика

```css
:root {
  /* Font Family */
  --font-sans:  'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --font-mono:  'JetBrains Mono', 'Fira Code', monospace;
  
  /* Font Sizes */
  --text-xs:    0.75rem;    /* 12px */
  --text-sm:    0.875rem;   /* 14px */
  --text-base:  1rem;       /* 16px */
  --text-lg:    1.125rem;   /* 18px */
  --text-xl:    1.25rem;    /* 20px */
  --text-2xl:   1.5rem;     /* 24px */
  --text-3xl:   1.875rem;   /* 30px */
  --text-4xl:   2.25rem;    /* 36px */
  
  /* Font Weights */
  --font-normal:   400;
  --font-medium:   500;
  --font-semibold: 600;
  --font-bold:     700;
  
  /* Line Heights */
  --leading-tight:  1.25;
  --leading-normal: 1.5;
  --leading-relaxed: 1.75;
}
```

### Spacing & Layout

```css
:root {
  /* Spacing Scale (4px base) */
  --space-1:  0.25rem;   /* 4px */
  --space-2:  0.5rem;    /* 8px */
  --space-3:  0.75rem;   /* 12px */
  --space-4:  1rem;      /* 16px */
  --space-5:  1.25rem;   /* 20px */
  --space-6:  1.5rem;    /* 24px */
  --space-8:  2rem;      /* 32px */
  --space-10: 2.5rem;    /* 40px */
  --space-12: 3rem;      /* 48px */
  --space-16: 4rem;      /* 64px */
  
  /* Border Radius */
  --radius-sm:  0.375rem;  /* 6px */
  --radius-md:  0.5rem;    /* 8px */
  --radius-lg:  0.75rem;   /* 12px */
  --radius-xl:  1rem;      /* 16px */
  --radius-full: 9999px;
  
  /* Shadows */
  --shadow-sm:  0 1px 2px rgba(0,0,0,0.3);
  --shadow-md:  0 4px 6px rgba(0,0,0,0.3);
  --shadow-lg:  0 10px 15px rgba(0,0,0,0.3);
  --shadow-xl:  0 20px 25px rgba(0,0,0,0.3);
  --shadow-glow: 0 0 20px rgba(124,58,237,0.3);  /* purple glow */
  
  /* Breakpoints */
  --bp-sm:  640px;
  --bp-md:  768px;
  --bp-lg:  1024px;
  --bp-xl:  1280px;
}
```

### Motion & Animation

```css
:root {
  /* Transitions */
  --transition-fast: 150ms ease;
  --transition-base: 200ms ease;
  --transition-slow: 300ms ease;
  
  /* Animations */
  --ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1);
  --ease-smooth: cubic-bezier(0.4, 0, 0.2, 1);
}

/* Scan result animation */
@keyframes scan-pulse {
  0%   { transform: scale(1); opacity: 1; }
  50%  { transform: scale(1.05); opacity: 0.9; }
  100% { transform: scale(1); opacity: 1; }
}

/* QR code fade-in */
@keyframes qr-appear {
  from { opacity: 0; transform: scale(0.95); }
  to   { opacity: 1; transform: scale(1); }
}

/* Success checkmark */
@keyframes checkmark-draw {
  0%   { stroke-dashoffset: 50; }
  100% { stroke-dashoffset: 0; }
}
```

---

## Component Library

### Buttons

```
┌─────────────────────────────────────────────────┐
│  [Primary]     [Secondary]    [Ghost]    [Danger] │
│  bg:primary    bg:transparent  bg:none    bg:red   │
│  text:white    border:primary  text:muted text:wht │
│                                                    │
│  Sizes: sm (32px) · md (40px) · lg (48px)         │
│  States: default · hover · active · disabled       │
│  Icons: left icon · right icon · icon-only         │
└─────────────────────────────────────────────────┘
```

```tsx
interface ButtonProps {
  variant: 'primary' | 'secondary' | 'ghost' | 'danger';
  size: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  children: React.ReactNode;
  onClick: () => void;
}
```

### Cards

```
┌─────────────────────────────────────┐
│  ┌─────────────────────────────┐    │   EventCard
│  │     [Image 16:9]            │    │   - image (optional)
│  └─────────────────────────────┘    │   - title
│  DevConf Almaty 2026                │   - date + venue
│  📅 15 июня · 📍 Almaty Arena      │   - ticket count badge
│  ┌──────┐                           │   - status badge
│  │  150 │ билетов продано           │   - action buttons
│  └──────┘                           │
│  ● Active        [Manage →]        │
└─────────────────────────────────────┘

┌─────────────────────────────────────┐
│  🎫 Standard                        │   TicketTypeCard
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  │   - name + price
│  💰 5,000 ₸ · 0.5 SOL              │   - supply progress
│  ████████████░░░  180/200           │   - transferable badge
│  🔄 Transferable                    │   - mint button
│              [Mint →]               │
└─────────────────────────────────────┘
```

### Status Badges

```
┌──────────────────────────────────────────────────┐
│  ● draft      bg:slate-700   text:slate-300      │
│  ● active     bg:emerald-900 text:emerald-400    │
│  ● completed  bg:blue-900    text:blue-400       │
│  ● cancelled  bg:red-900     text:red-400        │
│  ● pending    bg:amber-900   text:amber-400      │
│  ● paid       bg:emerald-900 text:emerald-400    │
│  ● minting    bg:violet-900  text:violet-400     │
│  ● sold       bg:blue-900    text:blue-400       │
└──────────────────────────────────────────────────┘
```

### Form Inputs

```tsx
interface InputProps {
  type: 'text' | 'email' | 'number' | 'tel' | 'password';
  label: string;
  placeholder?: string;
  helperText?: string;
  error?: string;
  prefix?: React.ReactNode;   // ₸, SOL, icon
  suffix?: React.ReactNode;
  disabled?: boolean;
}

// Style: rounded-lg, bg:bg-elevated, border:border, focus:ring-primary
// Height: 40px (md), 48px (lg)
```

### Payment Selector

```
┌──────────────────────────────────────────┐
│  💳 Способ оплаты                        │
│                                          │
│  ┌──────────┐ ┌──────────┐ ┌─────────┐ │
│  │          │ │          │ │         │ │
│  │  [Kaspi] │ │  [Card]  │ │  [SOL]  │ │
│  │   QR     │ │  Visa/MC │ │ Phantom │ │
│  │          │ │          │ │         │ │
│  └──────────┘ └──────────┘ └─────────┘ │
│   ✅ selected  ○            ○           │
└──────────────────────────────────────────┘
```

```tsx
interface PaymentSelectorProps {
  methods: ('kaspi' | 'stripe' | 'cloudpayments' | 'sol')[];
  selected: string;
  onSelect: (method: string) => void;
  prices: {
    fiat: number;
    currency: string;   // 'KZT'
    sol: number;
  };
}
```

### Modals

```
┌──────────────────────────────────────────┐
│  ╳                                        │  ConfirmModal
│                                          │  - title
│  ⚠️ Отменить мероприятие?                │  - description
│                                          │  - icon (warning/danger/info)
│  Все активные билеты будут отозваны.     │  - confirm button
│  Это действие необратимо.                │  - cancel button
│                                          │
│         [Отмена]  [Подтвердить]          │
└──────────────────────────────────────────┘
```

### Toast / Notification

```
┌──────────────────────────────────────────┐
│  ✅  Билет успешно создан                │  position: top-right
│      Mint: 9WzDX...tAWWM                │  auto-dismiss: 5s
│                               [Закрыть]  │  variants: success/error/
│                                          │  warning/info
└──────────────────────────────────────────┘
```

---

## App-Specific Components

### 1. TicketCard (Attendee Wallet)

```
┌──────────────────────────────────┐
│                                  │
│  ┌────────────────────────────┐  │   Градиент фон:
│  │  🎵 DevConf Almaty 2026   │  │   primary → primary-dark
│  │  15 июня · Almaty Arena   │  │
│  │                            │  │   Поля:
│  │  ┌──────────────────┐     │  │   - event title + date
│  │  │                  │     │  │   - venue
│  │  │    ██████████    │     │  │   - QR code (auto-refresh)
│  │  │    ██ QR ████    │     │  │   - ticket type + seat
│  │  │    ██ CODE ███   │     │  │   - on-chain verification
│  │  │    ██████████    │     │  │   - countdown to refresh
│  │  │                  │     │  │
│  │  └──────────────────┘     │  │   Анимация:
│  │                            │  │   - QR fade-in при refresh
│  │  🎫 Standard  │  A12      │  │   - pulse при <30s до expiry
│  │  ⏱ Обновление: 3:24      │  │
│  │                            │  │
│  │  ━━━━━━━━━━━━━━━━━━━━━━━ │  │
│  │  ✅ On-chain verified     │  │
│  │  Mint: 9WzDX...tAWWM     │  │
│  └────────────────────────────┘  │
│                                  │
│  [🔄 Продать]    [↗ Экспорт]   │
│                                  │
└──────────────────────────────────┘
```

### 2. ScanResultOverlay (Gate Scanner)

```
VALID:                            INVALID:
┌──────────────────────┐          ┌──────────────────────┐
│                      │          │                      │
│   ████████████████   │          │   ████████████████   │
│   ██             █   │          │   ██             █   │
│   ██    ╭───╮    █   │          │   ██      ╳      █   │
│   ██    │ ✓ │    █   │          │   ██             █   │
│   ██    ╰───╯    █   │          │   ██             █   │
│   ██             █   │          │   ████████████████   │
│   ████████████████   │          │                      │
│                      │          │   ИСПОЛЬЗОВАН        │
│   ПРОХОД РАЗРЕШЁН    │          │   15 июня, 09:45     │
│                      │          │   Gate: main         │
│   Standard │ A12     │          │                      │
│   Вход 1 из 1        │          │   (красный фон,      │
│                      │          │    vibrate: 300ms)    │
│   (зелёный фон,      │          │                      │
│    звук: success,     │          └──────────────────────┘
│    haptic: success)   │
│                      │          OFFLINE:
└──────────────────────┘          ┌──────────────────────┐
                                  │   ████████████████   │
                                  │   ██  ⚠  OFFLINE █  │
                                  │   ████████████████   │
                                  │                      │
                                  │   Проверено локально │
                                  │   Будет синхронизировано │
                                  │                      │
                                  │   (жёлтый фон,       │
                                  │    haptic: warning)   │
                                  └──────────────────────┘
```

**Тайминг:**
- Полноэкранный результат: 2 секунды
- Auto-return к камере
- Звук: `valid.mp3` (chime) / `invalid.mp3` (buzz)
- Haptic: `Haptics.notificationAsync(type)`

### 3. LiveDashboard (Organizer)

```
┌──────────────────────────────────────────────────────────┐
│  🎯 DevConf Almaty 2026                    ● Live       │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ │
│                                                          │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐  │
│  │   142    │ │   250    │ │    12    │ │     8    │  │
│  │ Прошли   │ │  Всего   │ │ чел/мин │ │ Откл.   │  │
│  │ ✅       │ │ 🎫       │ │ 📈       │ │ ❌       │  │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘  │
│                                                          │
│  По гейтам:                                              │
│  ┌────────────────────────────────────────────────────┐ │
│  │  main-entrance  ████████████████████░░░░  90 (63%) │ │
│  │  side-entrance  ████████████░░░░░░░░░░░  52 (37%) │ │
│  └────────────────────────────────────────────────────┘ │
│                                                          │
│  Последние сканирования (WebSocket live):                │
│  ┌──────────────────────────────────────────────────┐   │
│  │  09:45:23  ✅ Standard A12  main-entrance        │   │
│  │  09:45:21  ❌ USED          side-entrance        │   │
│  │  09:45:18  ✅ VIP B5        main-entrance        │   │
│  │  09:45:15  ✅ Standard A08  side-entrance        │   │
│  └──────────────────────────────────────────────────┘   │
│                                                          │
│  [📊 Все логи]  [📥 CSV]  [⚙ Настройки]               │
└──────────────────────────────────────────────────────────┘
```

---

## UI Flows (пошагово)

### Flow A: Organizer Dashboard — создание ивента и минт

```
Step 1: Landing                   Step 2: Connect Wallet
┌──────────────────────┐          ┌──────────────────────┐
│                      │          │                      │
│  🎫 Solana Ticketing │          │  Подключите кошелёк  │
│                      │          │                      │
│  Панель организатора │          │  ┌────────────────┐  │
│  мероприятий         │          │  │ 🟣 Phantom     │  │
│                      │          │  └────────────────┘  │
│  [Connect Wallet →]  │          │  ┌────────────────┐  │
│                      │          │  │ ☀️ Solflare    │  │
│                      │          │  └────────────────┘  │
└──────────────────────┘          └──────────────────────┘
        │                                  │
        ▼                                  ▼
Step 3: Event List                Step 4: Create Event
┌──────────────────────┐          ┌──────────────────────┐
│  Мои мероприятия     │          │  Новое мероприятие    │
│                      │          │                      │
│  ┌──────────────┐    │          │  Название:           │
│  │ DevConf 2026 │    │          │  [________________]  │
│  │ ● Active     │    │          │                      │
│  │ 150/200      │    │          │  Описание:           │
│  └──────────────┘    │          │  [________________]  │
│                      │          │  [________________]  │
│  ┌──────────────┐    │          │                      │
│  │ Meetup #5    │    │          │  Место:              │
│  │ ● Draft      │    │          │  [________________]  │
│  └──────────────┘    │          │                      │
│                      │          │  Дата начала:        │
│  [+ Создать →]       │          │  [__ / __ / ____]    │
│                      │          │                      │
└──────────────────────┘          │  [Создать →]         │
                                  └──────────────────────┘
        │                                  │
        ▼                                  ▼
Step 5: Ticket Types              Step 6: Mint
┌──────────────────────┐          ┌──────────────────────┐
│  Типы билетов        │          │  Минт билета         │
│                      │          │                      │
│  ┌──────────────┐    │          │  Тип: Standard       │
│  │ Standard     │    │          │                      │
│  │ 0.5 SOL      │    │          │  Получатель:         │
│  │ 0/200        │    │          │  ○ Wallet address    │
│  │ [Mint →]     │    │          │  ● Email/телефон     │
│  └──────────────┘    │          │                      │
│                      │          │  Email:              │
│  [+ Добавить тип]    │          │  [user@example.com]  │
│                      │          │                      │
│  ━━━━━━━━━━━━━━━━━━ │          │  Место (опц.):       │
│  [← Назад]           │          │  [A12]               │
│  [Активировать →]    │          │                      │
│                      │          │  [Заминтить →]       │
└──────────────────────┘          │  (opens Phantom)     │
                                  └──────────────────────┘
```

### Flow B: Attendee Wallet — получение и показ QR

```
Step 1: SMS/Email link            Step 2: Ticket View
┌──────────────────────┐          ┌──────────────────────┐
│  📩 Входящее:        │          │                      │
│                      │          │  🎵 DevConf 2026     │
│  "Ваш билет на       │          │  15 июня · Almaty    │
│   DevConf Almaty:    │          │                      │
│   https://w.ex/t/... │          │   ┌──────────────┐   │
│  "                   │          │   │  ██████████   │   │
│                      │          │   │  ██ QR ████   │   │
│  [Открыть ссылку →]  │          │   │  ██████████   │   │
│                      │          │   └──────────────┘   │
│  (автологин по       │          │                      │
│   auth_token)        │          │  🎫 Standard │ A12   │
│                      │          │  ⏱ 3:24              │
└──────────────────────┘          │                      │
                                  │  ✅ On-chain OK      │
                                  │  [🔄 Продать]        │
                                  └──────────────────────┘
```

### Flow C: Gate Scanner — сканирование QR

```
Step 1: Select Event              Step 2: Camera
┌──────────────────────┐          ┌──────────────────────┐
│  🔐 Gate Scanner     │          │  ┌──────────────────┐│
│                      │          │  │                  ││
│  Выберите ивент:     │          │  │                  ││
│  ┌──────────────┐    │          │  │    📷 CAMERA     ││
│  │ DevConf 2026 │    │          │  │    viewfinder    ││
│  └──────────────┘    │          │  │                  ││
│                      │          │  │  ┌────────────┐  ││
│  Gate ID:            │          │  │  │  scan area │  ││
│  [main-entrance ▼]   │          │  │  └────────────┘  ││
│                      │          │  │                  ││
│  [Начать →]          │          │  └──────────────────┘│
│                      │          │                      │
│  Network: ● Online   │          │  Gate: main-entrance │
│  Offline cache: 250  │          │  Сканирований: 142   │
└──────────────────────┘          └──────────────────────┘
        │                                  │
        ▼                                  ▼
Step 3a: VALID                    Step 3b: INVALID
┌──────────────────────┐          ┌──────────────────────┐
│  ████████████████████│          │  ████████████████████│
│  ██                ██│          │  ██                ██│
│  ██      ✅        ██│          │  ██       ❌       ██│
│  ██    VALID       ██│          │  ██     USED       ██│
│  ██                ██│          │  ██                ██│
│  ████████████████████│          │  ████████████████████│
│                      │          │                      │
│  Standard │ A12      │          │  Уже использован     │
│  Вход 1 из 1         │          │  09:45, main-gate    │
│                      │          │                      │
│  ▓▓▓▓▓▓▓▓▓▓░░░ 2s   │          │  ▓▓▓▓▓▓▓▓▓▓░░░ 2s   │
│  (auto → camera)     │          │  (auto → camera)     │
└──────────────────────┘          └──────────────────────┘
```

### Flow D: Public Event Page — покупка билета

```
Step 1: Event Page                Step 2: Payment
┌──────────────────────┐          ┌──────────────────────┐
│  🎵 DevConf 2026     │          │  Оплата              │
│  15 июня · Almaty    │          │                      │
│                      │          │  Standard × 1        │
│  [Banner Image]      │          │  5,000 ₸ / 0.5 SOL  │
│                      │          │                      │
│  ┌────┐ ┌────┐ ┌──┐ │          │  ┌────────────────┐  │
│  │Std │ │VIP │ │BS│ │          │  │   [Kaspi QR]   │  │
│  │5k₸ │ │20k │ │SO│ │          │  │   ┌────────┐   │  │
│  │180/ │ │45/ │ │LD│ │          │  │   │████████│   │  │
│  │ [→] │ │[→] │ │  │ │          │  │   │██ QR ██│   │  │
│  └────┘ └────┘ └──┘ │          │  │   │████████│   │  │
│                      │          │  │   └────────┘   │  │
│  💳 Kaspi ○Card ○SOL │          │  │  Откройте Kaspi│  │
│  📧 [email@____]     │          │  │  и отсканируйте│  │
│  [Перейти к оплате →]│          │  └────────────────┘  │
└──────────────────────┘          │                      │
                                  │  ⏱ Заказ истекает:   │
        │                         │     14:23            │
        ▼                         └──────────────────────┘
Step 3: Success                          │
┌──────────────────────┐                 ▼
│                      │          Step 2b: SOL Payment
│  ✅ Билет оплачен!   │          ┌──────────────────────┐
│                      │          │  Оплата SOL          │
│  NFT минтится...     │          │                      │
│  ████████░░░  80%    │          │  Отправьте 0.5 SOL   │
│                      │          │  на:                 │
│  Ваш билет придёт    │          │  7xKXt...sgAsU       │
│  на user@example.com │          │                      │
│                      │          │  [Подтвердить в      │
│  Или откройте:       │          │   Phantom →]         │
│  [Мой билет →]       │          │                      │
│                      │          │  ⏱ 14:23            │
└──────────────────────┘          └──────────────────────┘
```

---

## Responsive Strategy

| Breakpoint | App | Layout |
|-----------|-----|--------|
| **Mobile (<640px)** | Attendee Wallet, Gate Scanner | Single column, bottom nav, full-width cards |
| **Tablet (640-1024px)** | Dashboard | 2-column grid, collapsible sidebar |
| **Desktop (>1024px)** | Dashboard, Public Page | 3-column layout, fixed sidebar |

### Mobile-first правила
- Touch targets: min 44×44px
- QR code: min 200×200px для надёжного сканирования
- Scan result overlay: 100vh × 100vw (полноэкранный)
- Bottom sheet для модалок на мобильных

---

## Accessibility

| Правило | Реализация |
|---------|-----------|
| Color contrast | WCAG AA minimum (4.5:1 для текста) |
| Focus indicators | `outline: 2px solid var(--color-primary)` |
| Screen reader | `aria-label` для всех интерактивных элементов |
| Scan result | Sound + Haptic + Visual (тройное подтверждение) |
| Error messages | `role="alert"` + `aria-live="assertive"` |
| Font size | `rem`-based, respects user browser settings |

---

## Применение Design System

| App | Stack | CSS Method |
|-----|-------|-----------|
| Organizer Dashboard | Next.js + React | CSS Modules + CSS Variables |
| Attendee Wallet | React SPA/PWA | CSS Modules + CSS Variables |
| Gate Scanner | Expo (React Native) | StyleSheet + theme object (mirror CSS vars) |
| Public Event Page | Next.js (SSR) | CSS Modules + CSS Variables |

### React Native Theme (mirror для Expo)

```typescript
export const theme = {
  colors: {
    primary: '#7C3AED',
    primaryLight: '#A78BFA',
    primaryDark: '#5B21B6',
    success: '#10B981',
    danger: '#EF4444',
    warning: '#F59E0B',
    bg: '#0F172A',
    bgCard: '#1E293B',
    text: '#F8FAFC',
    textMuted: '#94A3B8',
  },
  spacing: {
    xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48,
  },
  borderRadius: {
    sm: 6, md: 8, lg: 12, xl: 16, full: 9999,
  },
  typography: {
    fontFamily: 'Inter',
    sizes: { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30 },
    weights: { normal: '400', medium: '500', semibold: '600', bold: '700' },
  },
} as const;
```
