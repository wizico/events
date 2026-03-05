# 17. Frontend — Primary Market (Public-Facing)

> Архитектура и спецификация публичного Next.js-приложения: афиша, страница мероприятия, покупка билета, статус заказа.  
> Это приложение принимает **основную пользовательскую нагрузку** — все покупатели приходят сюда.

---

## Назначение

| Аспект | Описание |
|--------|----------|
| **Что** | Публичный веб-сайт для покупки билетов на мероприятия |
| **Кто** | Покупатели (без авторизации), поисковые роботы, социальные сети |
| **Где** | `frontend/` — отдельное Next.js App Router приложение |
| **Зачем** | Основная точка входа пользователей: SEO, конверсия, покупка |
| **Нагрузка** | Высокая — весь трафик первичного рынка (афиша, поиск, покупка) |

### Отличие от других приложений

```
frontend/          → Публичный сайт + ЛК (покупатели, SEO, SSR)    ← ВЫ ЗДЕСЬ
admin/             → Панель организатора (аутентифицированная, CSR)
mobile/            → Gate Scanner (Expo, сканирование QR)
```

---

## Стек технологий

| Компонент | Технология | Обоснование |
|-----------|-----------|-------------|
| Framework | **Next.js 15** (App Router) | SSR/SSG, SEO, Image Optimization, Route Handlers |
| Runtime | React 19 + TypeScript | Серверные компоненты, streaming, Suspense |
| Стилизация | CSS Modules + CSS Variables | Design tokens из `docs/13-design-system.md`, нет runtime CSS |
| Шрифт | Inter (Google Fonts, `next/font`) | Быстрая загрузка через font optimization |
| Иконки | Lucide React | Lightweight, tree-shakeable |
| HTTP Client | Нативный `fetch` | Кэширование Next.js, deduplication, revalidation |
| Формы | React Hook Form + Zod | Валидация на клиенте и сервере |
| State | React Context + `useOptimistic` | Минимальный state, данные на сервере |
| Платежи | Stripe Elements, Kaspi QR Image, Phantom SDK | Встроенные компоненты платёжных провайдеров |
| Аналитика | Google Analytics 4 + GTM | Конверсия, поведение |
| Deploy | Vercel | Edge network, ISR, Preview Deployments |

---

## Архитектура

### Серверные vs. Клиентские компоненты

```
Server Components (default)          Client Components ('use client')
─────────────────────────            ─────────────────────────────────
• Страница афиши                     • PaymentSelector
• Страница мероприятия               • TicketTypeSelector (counter)
• SEO metadata                       • CheckoutForm
• Рендер HTML статических блоков     • OrderStatusPoller
• Fetch данных из API                • Kaspi QR Modal
                                     • Phantom Connect Button
                                     • CountdownTimer
                                     • Toasts / Notifications
```

### Принцип: Server-first

1. **По умолчанию — Server Component.** Данные загружаются на сервере, HTML готов к SEO.
2. **`'use client'` только для интерактивности:** формы, таймеры, payment SDK, WebSocket.
3. **Никогда не `'use client'` на page level.** Страница всегда серверная, интерактивные части — отдельные компоненты.

### High-Level Data Flow

```
                    ┌─────────────────────────────────┐
                    │         Vercel Edge CDN          │
                    │  (Static, ISR, SSR Streaming)    │
                    └──────────┬──────────────────────┘
                               │
                    ┌──────────▼──────────────────────┐
                    │      Next.js App Router          │
                    │  ┌─────────────────────────────┐ │
                    │  │ Server Components            │ │
                    │  │ • fetch → Backend API        │ │
                    │  │ • generateMetadata()         │ │
                    │  │ • Streaming + Suspense       │ │
                    │  └─────────────┬───────────────┘ │
                    │                │                  │
                    │  ┌─────────────▼───────────────┐ │
                    │  │ Client Components            │ │
                    │  │ • Interactivity              │ │
                    │  │ • Payment SDKs               │ │
                    │  │ • Polling / WebSocket        │ │
                    │  └─────────────────────────────┘ │
                    └──────────┬──────────────────────┘
                               │ fetch / API calls
                    ┌──────────▼──────────────────────┐
                    │     Backend API (NestJS)         │
                    │   POST /events/:id/purchase      │
                    │   GET  /events/:id/public        │
                    │   GET  /orders/:orderId          │
                    │   POST /webhooks/*               │
                    └─────────────────────────────────┘
```

---

## Карта страниц (Page Map)

```
frontend/
├── src/
│   ├── app/
│   ├── layout.tsx                    # Root layout (метатеги, шрифт, analytics)
│   ├── page.tsx                      # Главная / Афиша — каталог мероприятий
│   │
│   ├── events/
│   │   └── [slug]/
│   │       ├── page.tsx              # Страница мероприятия (SSR)
│   │       └── purchase/
│   │           └── page.tsx          # Checkout — выбор билета + оплата
│   │
│   ├── orders/
│   │   └── [orderId]/
│   │       ├── page.tsx              # Статус заказа (polling)
│   │       └── success/
│   │           └── page.tsx          # Успешная покупка + ссылка на билет
│   │
│   ├── categories/
│   │   └── [category]/
│   │       └── page.tsx              # Афиша по категории (concerts, sports, ...)
│   │
│   ├── search/
│   │   └── page.tsx                  # Результаты поиска
│   │
│   ├── about/
│   │   └── page.tsx                  # О платформе (static)
│   │
│   │
│   ├── my/                              # Личный кабинет (заменяет attendee-wallet)
│   │   ├── layout.tsx               # Layout ЛК (навигация: Мои билеты, Заказы, Профиль)
│   │   ├── page.tsx                 # Редирект на /my/tickets
│   │   ├── tickets/
│   │   │   ├── page.tsx             # Список моих билетов (активные + прошедшие)
│   │   │   └── [ticketId]/
│   │   │       └── page.tsx         # Карточка билета + динамический QR-код
│   │   └── orders/
│   │       └── page.tsx             # История заказов
│   │
│   ├── not-found.tsx                 # Custom 404
│   ├── error.tsx                     # Global error boundary
│   └── sitemap.ts                    # Динамический sitemap.xml
│
├── components/
│   ├── layout/
│   │   ├── Header.tsx                # Навигация, поиск, логотип
│   │   ├── Footer.tsx                # Ссылки, юридическая информация
│   │   └── MobileNav.tsx             # Bottom sheet / burger menu
│   │
│   ├── events/
│   │   ├── EventCard.tsx             # Карточка ивента (афиша)
│   │   ├── EventGrid.tsx             # Grid/List каталога
│   │   ├── EventHero.tsx             # Hero-секция страницы мероприятия
│   │   ├── EventDetails.tsx          # Описание, место, время
│   │   ├── EventCountdown.tsx        # Обратный отсчёт до мероприятия
│   │   └── CategoryFilter.tsx        # Фильтр по категориям
│   │
│   ├── tickets/
│   │   ├── TicketTypeCard.tsx         # Карточка типа билета (цена, остаток)
│   │   ├── TicketTypeSelector.tsx     # Выбор типа + количества
│   │   └── SeatSelector.tsx           # Выбор места (dropdown для GA, seatmap для assigned)
│   │
│   ├── seatmap/
│   │   ├── SeatmapViewer.tsx          # SVG-рендер зала (публичный, read-only + seat pick)
│   │   ├── SeatNode.tsx               # Одно место (SVG rect/circle с состоянием)
│   │   ├── SectionLabel.tsx           # Подпись секции/ряда
│   │   ├── ZoomPanControls.tsx        # Pinch-zoom + pan (touch + mouse)
│   │   ├── SeatLegend.tsx             # Легенда: свободно/занято/выбрано/locked
│   │   ├── SeatTooltip.tsx            # Тултип: ряд, место, цена, тип
│   │   └── MiniMap.tsx                # Миникарта для навигации по большим залам
│   │
│   │   > SeatmapBuilder.tsx живёт в admin/ — это компонент панели организатора.
│   │
│   ├── checkout/
│   │   ├── CheckoutForm.tsx           # Форма: email, телефон, wallet
│   │   ├── PaymentSelector.tsx        # Выбор способа оплаты
│   │   ├── KaspiQrModal.tsx           # Kaspi QR код для сканирования
│   │   ├── StripeCheckout.tsx         # Stripe Elements embedded form
│   │   ├── PhantomPayButton.tsx       # Кнопка оплаты SOL через Phantom
│   │   ├── OrderSummary.tsx           # Итого: тип, цена, комиссия
│   │   └── CountdownTimer.tsx         # Таймер 15 мин (TTL заказа)
│   │
│   ├── orders/
│   │   ├── OrderStatusPoller.tsx      # Polling статуса каждые 3 сек
│   │   ├── MintProgress.tsx           # Прогресс минта NFT
│   │   └── SuccessCard.tsx            # Карточка «билет оплачен»
│   │
│   ├── marketplace/
│   │   ├── ResaleSection.tsx          # Секция вторичного рынка
│   │   ├── ListingCard.tsx            # Карточка листинга
│   │   └── ResaleBadge.tsx            # «Перепродажа», ценовой потолок
│   │
│   └── ui/
│       ├── Button.tsx
│       ├── Input.tsx
│       ├── Badge.tsx
│       ├── Modal.tsx
│       ├── Skeleton.tsx
│       ├── Toast.tsx
│       └── Spinner.tsx
│
├── lib/
│   ├── api.ts                         # fetch-обёртка для Backend API
│   ├── config.ts                      # ENV variables, feature flags
│   ├── formatters.ts                  # Форматирование цен, дат, адресов
│   ├── seo.ts                         # Хелперы для generateMetadata
│   └── types.ts                       # Shared TypeScript interfaces
│
├── styles/
│   ├── globals.css                    # CSS Variables (design tokens), reset
│   ├── layout.module.css
│   └── components/                    # Per-component CSS Modules
│
├── public/
│   ├── og-default.jpg                 # Default OG image
│   ├── favicon.ico
│   └── manifest.json
│
├── next.config.ts
├── package.json
└── tsconfig.json
```

---

## Design System

> Спокойный, уверенный визуал. Много воздуха, контрастная типографика,
> минимализм с акцентами через цвет. Никакого шума, никаких декоративных emoji.
> Эстетика: Linear, Stripe, Vercel -- серьезный продукт, который не нужно
> украшать, потому что содержание говорит само за себя.

### Color Palette

```css
:root {
  /* -- Neutral (warm gray) -- */
  --neutral-0:   #ffffff;
  --neutral-50:  #fafaf9;
  --neutral-100: #f5f5f4;
  --neutral-200: #e7e5e4;
  --neutral-300: #d6d3d1;
  --neutral-400: #a8a29e;
  --neutral-500: #78716c;
  --neutral-600: #57534e;
  --neutral-700: #44403c;
  --neutral-800: #292524;
  --neutral-900: #1c1917;
  --neutral-950: #0c0a09;

  /* -- Brand (indigo) -- */
  --brand-50:    #eef2ff;
  --brand-100:   #e0e7ff;
  --brand-500:   #6366f1;
  --brand-600:   #4f46e5;
  --brand-700:   #4338ca;

  /* -- Accent (amber-orange, warm contrast to indigo) -- */
  --accent-500:  #f97316;
  --accent-600:  #ea580c;

  /* -- Semantic -- */
  --success-500: #22c55e;   --success-50: #f0fdf4;
  --error-500:   #ef4444;   --error-50:   #fef2f2;
  --warning-500: #eab308;   --warning-50: #fefce8;
  --info-500:    #3b82f6;   --info-50:    #eff6ff;

  /* -- Surfaces -- */
  --surface-primary:   var(--neutral-0);
  --surface-secondary: var(--neutral-50);
  --surface-elevated:  var(--neutral-0);
  --surface-overlay:   rgba(12, 10, 9, 0.6);

  /* -- Text -- */
  --text-primary:   var(--neutral-900);
  --text-secondary: var(--neutral-500);
  --text-tertiary:  var(--neutral-400);
  --text-inverse:   var(--neutral-0);
  --text-brand:     var(--brand-600);
}

/* Dark mode */
[data-theme="dark"] {
  --surface-primary:   var(--neutral-950);
  --surface-secondary: var(--neutral-900);
  --surface-elevated:  var(--neutral-800);
  --text-primary:      var(--neutral-50);
  --text-secondary:    var(--neutral-400);
  --text-tertiary:     var(--neutral-600);
  --text-inverse:      var(--neutral-950);
}
```

### Typography

```css
:root {
  --font-sans:  'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --font-mono:  'JetBrains Mono', 'SF Mono', 'Fira Code', monospace;

  /* Type Scale (major third, 1.25) */
  --text-xs:    0.75rem;    /* 12px */
  --text-sm:    0.875rem;   /* 14px */
  --text-base:  1rem;       /* 16px */
  --text-lg:    1.125rem;   /* 18px */
  --text-xl:    1.25rem;    /* 20px */
  --text-2xl:   1.5rem;     /* 24px */
  --text-3xl:   1.875rem;   /* 30px */
  --text-4xl:   2.25rem;    /* 36px */
  --text-5xl:   3rem;       /* 48px */

  --leading-tight:   1.25;
  --leading-normal:  1.5;
  --leading-relaxed: 1.625;

  --font-normal:   400;
  --font-medium:   500;
  --font-semibold: 600;
  --font-bold:     700;

  --tracking-tight:  -0.025em;
  --tracking-normal:  0;
  --tracking-wide:    0.025em;
}
```

Headings: Inter SemiBold, tracking tight. Body: Inter Regular, leading normal.
Caption/Label: Inter Medium 12-14px, tracking wide, uppercase для labels.
Mono: JetBrains Mono для mint addresses, order IDs, countdown digits.

### Spacing

```css
:root {
  --space-1:   0.25rem;   /*  4px */
  --space-2:   0.5rem;    /*  8px */
  --space-3:   0.75rem;   /* 12px */
  --space-4:   1rem;      /* 16px */
  --space-5:   1.25rem;   /* 20px */
  --space-6:   1.5rem;    /* 24px */
  --space-8:   2rem;      /* 32px */
  --space-10:  2.5rem;    /* 40px */
  --space-12:  3rem;      /* 48px */
  --space-16:  4rem;      /* 64px */
  --space-20:  5rem;      /* 80px */
}
```

### Radius, Shadows, Borders

```css
:root {
  --radius-sm:   0.375rem;  /*  6px */
  --radius-md:   0.5rem;    /*  8px */
  --radius-lg:   0.75rem;   /* 12px */
  --radius-xl:   1rem;      /* 16px */
  --radius-full: 9999px;

  --shadow-xs: 0 1px 2px rgba(0,0,0,0.05);
  --shadow-sm: 0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06);
  --shadow-md: 0 4px 6px rgba(0,0,0,0.07), 0 2px 4px rgba(0,0,0,0.06);
  --shadow-lg: 0 10px 15px rgba(0,0,0,0.1), 0 4px 6px rgba(0,0,0,0.05);
  --shadow-xl: 0 20px 25px rgba(0,0,0,0.1), 0 10px 10px rgba(0,0,0,0.04);

  --border-default: 1px solid var(--neutral-200);
  --border-strong:  1px solid var(--neutral-300);
}
```

### Responsive Breakpoints

```css
:root {
  --bp-sm:   640px;    /* Mobile landscape */
  --bp-md:   768px;    /* Tablet */
  --bp-lg:  1024px;    /* Desktop */
  --bp-xl:  1280px;    /* Wide desktop */
  --bp-2xl: 1536px;    /* Ultra-wide */
}

/* Container */
.container {
  width: 100%;
  max-width: var(--bp-xl);
  margin: 0 auto;
  padding-inline: var(--space-4);
}
@media (min-width: 768px)  { .container { padding-inline: var(--space-6); } }
@media (min-width: 1024px) { .container { padding-inline: var(--space-8); } }

/* Catalog Grid */
.grid-catalog {
  display: grid;
  gap: var(--space-6);
  grid-template-columns: 1fr;                            /* Mobile: 1 col */
}
@media (min-width: 640px)  { .grid-catalog { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 1024px) { .grid-catalog { grid-template-columns: repeat(3, 1fr); } }
@media (min-width: 1280px) { .grid-catalog { grid-template-columns: repeat(4, 1fr); } }
```

### Motion

```css
:root {
  --duration-fast:   150ms;
  --duration-normal: 250ms;
  --duration-slow:   400ms;
  --duration-slower: 600ms;

  --ease-out:    cubic-bezier(0.16, 1, 0.3, 1);
  --ease-in:     cubic-bezier(0.7, 0, 0.84, 0);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

| Element | Animation | Duration | Easing |
|---------|-----------|----------|--------|
| Hover (cards)   | translateY(-2px) + shadow-md | fast    | ease-out |
| Page transition | opacity fade                 | normal  | ease-out |
| Modal open      | scale(0.95)->1 + fade        | normal  | ease-out |
| Toast enter     | slide-in from top            | normal  | ease-out |
| Skeleton shimmer| gradient sweep               | 1.5s    | linear   |
| Success state   | scale(0.9)->1                | slow    | ease-spring |
| Countdown digits| tabular-nums, no layout shift| --      | -- |
| Seatmap zoom    | transform scale              | fast    | ease-out |

### Icons

Набор: **Lucide Icons** (MIT, tree-shakeable, 24px grid, 1.5px stroke).

| Size | Use case | Inline with |
|------|----------|-------------|
| 16px | Badges, metadata           | text-sm  |
| 20px | Navigation, form inputs    | text-base |
| 24px | Cards, hero                | standalone |
| 32px | Empty states, features     | standalone |

Никаких emoji. Каждая иконка -- SVG, стилизуется через `currentColor`.

### Component Specs

#### Button

| Variant   | Background  | Text      | Border    | Use case        |
|-----------|-------------|-----------|-----------|-----------------|
| primary   | brand-600   | white     | none      | CTA: Купить     |
| secondary | transparent | brand-600 | brand-200 | Вторичные actions |
| ghost     | transparent | neutral-700 | none    | Навигация, links |
| danger    | error-500   | white     | none      | Отмена, удаление |

| Size | Height | Padding-x | Font     |
|------|--------|-----------|----------|
| sm   | 32px   | 12px      | text-sm  |
| md   | 40px   | 16px      | text-sm  |
| lg   | 48px   | 24px      | text-base |

States: default, hover (darken 10%), active (darken 15%),
focus (ring 2px brand-500/30), disabled (opacity 0.5), loading (spinner + text dim).

#### EventCard

```
+---------------------------------------+
|                                       |
|        [image, aspect 16:9,           |
|         object-fit: cover,            |
|         radius-lg top]                |
|                                       |
+---------------------------------------+
| 15 июн                   Концерт      |  text-xs, neutral-500 + Badge
| DevConf Almaty 2026                   |  text-lg, semibold, line-clamp-2
| 09:00  /  Almaty Arena                |  text-sm, neutral-500, Lucide icons
|                                       |
| от 5 000 T                [Купить ->] |  text-lg bold + Button sm primary
+---------------------------------------+
```

radius: radius-lg. shadow: shadow-sm. hover: shadow-md + translateY(-2px).
transition: duration-normal ease-out. overflow: hidden.
Mobile: full-width card, horizontal scroll carousel.

#### TicketTypeCard

border: border-default. radius: radius-lg. padding: space-5.
Selected state: border 2px brand-600 + brand-50 background.
Sold out: opacity 0.5, badge "Sold out" error-500.
Progress bar: brand-600 fill, neutral-200 track, height 4px, radius-full.

#### Seatmap Seat States

| Status    | Fill      | Stroke    | Cursor      | Opacity |
|-----------|-----------|-----------|-------------|---------|
| available | brand-50  | brand-200 | pointer     | 1.0     |
| selected  | brand-600 | brand-700 | pointer     | 1.0     |
| locked    | neutral-200 | neutral-300 | not-allowed | 0.6 |
| sold      | neutral-100 | neutral-200 | default   | 0.4     |
| hover     | brand-100 | brand-300 | pointer     | 1.0     |

#### Empty States

SVG line art illustration (brand-100 + neutral-300), 120x120px.
Heading: text-lg. Description: text-sm, neutral-500. CTA: Button secondary.
Используются для: пустой афиши, нет результатов, нет билетов в ЛК.

### Accessibility

- Contrast ratio: WCAG AA minimum (4.5:1 text, 3:1 large text)
- Focus ring: 2px offset, brand-500/30, visible on Tab navigation
- Touch targets: min 44x44px on mobile
- Reduced motion: @media (prefers-reduced-motion: reduce) -- отключить анимации
- aria-labels на всех interactive элементах seatmap
- Skip-to-content link

---


### 1. Главная / Афиша (`/`)

**Rendering:** ISR (Incremental Static Regeneration), revalidate = 60 сек

**Назначение:** Каталог всех ближайших мероприятий. Точка входа для органического трафика.

```
┌──────────────────────────────────────────────────────────────┐
│  SolanaTickets                                  [i:Search] │
│━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━│
│                                                              │
│  Hero-баннер: ближайший популярный ивент (CTA: Купить)      │
│                                                              │
│  ─── Фильтры ──────────────────────────────────────────────│
│  [Все] [Концерты] [Спорт] [Выставки] [Другое]              │
│  Город: [Алматы v]   Дата: [Ближайшие v]                   │
│                                                              │
│  ─── Ближайшие мероприятия ────────────────────────────────│
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐      │
│  │ [Image]  │ │ [Image]  │ │ [Image]  │ │ [Image]  │      │
│  │ DevConf  │ │ FC Kairat│ │ Museum X │ │ Jazz Fest│      │
│  │ 15 июня  │ │ 20 июня  │ │ 1-30 июн │ │ 25 июня  │      │
│  │ от 5000₸ │ │ от 3000₸ │ │ от 2000₸ │ │ от 8000₸ │      │
│  │ [Купить] │ │ [Купить] │ │ [Купить] │ │ [Купить] │      │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘      │
│                                                              │
│  [Показать ещё →]                                           │
│                                                              │
│━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━│
│  Footer: О платформе · Поддержка · Правила · Solana ◎       │
└──────────────────────────────────────────────────────────────┘
```

**Данные:**

```typescript
// app/page.tsx (Server Component)
async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const events = await fetchEvents({
    status: 'active',
    city: searchParams.city,
    category: searchParams.category,
    page: searchParams.page ?? 1,
    limit: 12,
  });

  return (
    <>
      <HeroBanner event={events.featured} />
      <CategoryFilter active={searchParams.category} />
      <EventGrid events={events.data} />
      <Pagination total={events.total} />
    </>
  );
}
```

**API:**
```
GET /events/public?status=active&city=almaty&category=concerts&page=1&limit=12
```

**SEO:**
```typescript
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Билеты на мероприятия — SolanaTickets',
    description: 'Покупайте билеты на концерты, спорт, выставки. NFT-билеты с защитой от подделок.',
    openGraph: {
      title: 'SolanaTickets — Билеты на мероприятия',
      description: 'NFT-билеты с защитой от подделок',
      images: ['/og-default.jpg'],
    },
  };
}
```

---

### 2. Страница мероприятия (`/events/[slug]`)

**Rendering:** SSR (динамические данные: остаток билетов, цены)

**Назначение:** Подробная информация + выбор типа билета + CTA «Купить».  
Это **основная посадочная страница** для рекламного трафика.

```
┌──────────────────────────────────────────────────────────────┐
│  ← Назад к афише                                            │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │                                                        │ │
│  │              [Hero Image / Banner]                     │ │
│  │                                                        │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                              │
│  DevConf Almaty 2026                                        │
│                                                              │
│                                                              │
│  15 июня 2026, 09:00 -- 18:00                                │
│  Almaty Arena, пр. Абая 44                                   │
│  Концерты / IT                                               │
│                                                              │
│  Начало через: 12д 5ч 34мин  <-- EventCountdown (client)    │
│                                                              │
│  ─── Описание ─────────────────────────────────────────────│
│  Крупнейшая tech-конференция Центральной Азии.              │
│  3 сцены, 40 спикеров, networking area...                   │
│                                                              │
│  ─── Билеты ───────────────────────────────────────────────│
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐          │
│  │  Standard   │ │    VIP      │ │  Backstage  │          │
│  │  5,000 ₸    │ │  20,000 ₸   │ │  50,000 ₸   │          │
│  │  0.5 SOL    │ │  2 SOL      │ │  5 SOL      │          │
│  │  ━━━━━━━━━  │ │  ━━━━━━░░░  │ │  SOLD OUT   │          │
│  │  180/200    │ │  45/50      │ │  10/10      │          │
│  │ [Купить →]  │ │ [Купить →]  │ │  —          │          │
│  └─────────────┘ └─────────────┘ └─────────────┘          │
│                                                              │
│  ─── Вторичный рынок (если есть) ──────────────────────────│
│  ┌──────────────────────────────────────────────────────┐  │
│  │  VIP · B5 · 18,000 ₸   [Купить]                     │  │
│  │  Standard · A22 · 6,000 ₸   [Купить]                │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  ─── Организатор ──────────────────────────────────────────│
│  DevConf KZ · 12 мероприятий · ★ 4.8                       │
│                                                              │
│  ─── Место проведения (карта) ─────────────────────────────│
│  ┌────────────────────────────────────────────────────────┐ │
│  │  [Yandex/Google Map embed — Almaty Arena]              │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

**Данные:**

```typescript
// app/events/[slug]/page.tsx (Server Component)
async function EventPage({ params }: { params: { slug: string } }) {
  const event = await fetchEventBySlug(params.slug);
  if (!event) notFound();

  const listings = event.resaleEnabled
    ? await fetchListings(event.id)
    : [];

  return (
    <>
      <EventHero event={event} />
      <EventDetails event={event} />
      <EventCountdown targetDate={event.startAt} /> {/* Client Component */}
      <TicketTypeSelector types={event.ticketTypes} eventSlug={params.slug} />
      {listings.length > 0 && <ResaleSection listings={listings} />}
      <OrganizerInfo organizer={event.organizer} />
      <VenueMap venue={event.venue} coordinates={event.coordinates} />
    </>
  );
}

export async function generateMetadata({ params }): Promise<Metadata> {
  const event = await fetchEventBySlug(params.slug);
  return {
    title: `${event.title} — Билеты | SolanaTickets`,
    description: `Купить билеты на ${event.title}. ${event.venue}, ${formatDate(event.startAt)}. От ${formatPrice(event.minPrice)} ₸`,
    openGraph: {
      title: event.title,
      description: event.description?.slice(0, 160),
      images: [event.imageUrl || '/og-default.jpg'],
      type: 'website',
    },
  };
}
```

**API:**
```
GET /events/public/:slug         — мероприятие с ticket_types
GET /marketplace/events/:id/listings — листинги вторичного рынка
```

---

### 3. Checkout / Покупка (`/events/[slug]/purchase`)

**Rendering:** SSR (Server Component wrapper) + Client Components (форма, оплата)

**Назначение:** Оформление заказа. Критический flow конверсии.

```
┌──────────────────────────────────────────────────────────────┐
│  ← DevConf Almaty 2026                                      │
│                                                              │
│  ━━━ Оформление заказа ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ │
│                                                              │
│  ┌──────── Шаг 1: Билет ────────────────────────────────┐  │
│  │  Standard × 1                                         │  │
│  │  5,000 ₸ / 0.5 SOL                                   │  │
│  │  Место: [A12 ▼]                                       │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────── Шаг 2: Контакт ──────────────────────────────┐  │
│  │  Email*:   [user@example.com     ]                    │  │
│  │  Телефон:  [+7 700 123 4567      ]                    │  │
│  │                                                        │  │
│  │  Билет придёт на указанный email                      │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────── Шаг 3: Оплата ───────────────────────────────┐  │
│  │  ┌────────┐  ┌────────┐  ┌────────┐                  │  │
│  │  │ Kaspi  │  │  Card  │  │  SOL   │                  │  │
│  │  │  QR    │  │ Visa/MC│  │Phantom │                  │  │
│  │  │  (*)  │  │        │  │        │                  │  │
│  │  └────────┘  └────────┘  └────────┘                  │  │
│  │                                                        │  │
│  │  ┌────────────────────────────────────────────────┐   │  │
│  │  │  Kaspi QR:                                      │   │  │
│  │  │  ┌────────────┐                                 │   │  │
│  │  │  │ ██████████ │  Откройте Kaspi и               │   │  │
│  │  │  │ ██ QR ████ │  отсканируйте код               │   │  │
│  │  │  │ ██████████ │                                 │   │  │
│  │  │  └────────────┘                                 │   │  │
│  │  └────────────────────────────────────────────────┘   │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────── Итого ────────────────────────────────────────┐  │
│  │  Standard × 1 .......................... 5,000 ₸      │  │
│  │  Сервисный сбор .......................... 250 ₸      │  │
│  │  ─────────────────────────────────────────────────    │  │
│  │  ИТОГО: 5,250 ₸                                      │  │
│  │                                                        │  │
│  │  Заказ резервирован на: 14:23                         │  │
│  │                                                        │  │
│  │  [ Оплатить 5,250 ₸ →]                               │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                              │
│  Покупая, вы соглашаетесь с Правилами покупки              │
└──────────────────────────────────────────────────────────────┘
```

**Purchase Flow (State Machine):**

```
                       ┌─── idle ───┐
                       │            │
              user fills form       │
                       │            │
                       ▼            │
                   validating ──────┘ (errors)
                       │
              POST /purchase
                       │
                   ┌───▼────┐
                   │creating│ (spinner)
                   └───┬────┘
                       │
              ┌────────▼────────┐
              │  order_created  │ orderId + paymentData
              └────┬───┬───┬───┘
                   │   │   │
          ┌────────┘   │   └────────┐
          ▼            ▼            ▼
     kaspi_qr     stripe_form   phantom_popup
    (show QR)    (Stripe El.)  (sign TX)
          │            │            │
          │     webhook │     confirm-sol
          │            │            │
          └────────┬───┘────────────┘
                   ▼
            awaiting_payment
          (polling GET /orders/:id)
                   │
          ┌────────┼────────┐
          ▼        ▼        ▼
        paid     expired   failed
          │
          ▼
       minting (NFT создаётся)
          │
          ▼
       completed → redirect /orders/:id/success
```

**API Endpoints задействуемые на Checkout:**

```
POST /events/:eventId/purchase      → создать заказ, получить paymentData
POST /orders/:orderId/confirm-sol   → подтвердить SOL-оплату (txSignature)
GET  /orders/:orderId               → polling статуса (каждые 3 сек)
POST /orders/:orderId/cancel        → отмена (только pending)
```

---

### 4. Статус заказа (`/orders/[orderId]`)

**Rendering:** SSR (initial) + Client Component (polling)

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  Заказ #aab38400                                            │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  ● Ожидание оплаты                                     │ │
│  │  ────●────────●─────────●──────────●──────────●──────  │ │
│  │  создан    оплата    подтв.     минт NFT   готово     │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                              │
│  DevConf Almaty 2026                                        │
│  Standard × 1 · Место: A12                                  │
│  5,250 ₸ · Kaspi QR                                        │
│                                                              │
│  Истекает через: 12:45                                      │
│                                                              │
│  [Отменить заказ]                                           │
└──────────────────────────────────────────────────────────────┘
```

---

### 5. Успешная покупка (`/orders/[orderId]/success`)

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│                    [check]                                   │
│           Билет оплачен!                                    │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  DevConf Almaty 2026                                   │ │
│  │  15 июня 2026, 09:00                                   │ │
│  │  Almaty Arena                                          │ │
│  │  Standard / Место A12                                  │ │
│  │                                                        │ │
│  │  NFT: Создан                                           │ │
│  │  Mint: 9WzDX...tAWWM                                  │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                              │
│  Ваш билет отправлен на user@example.com                    │
│                                                              │
│  [Открыть мой билет ->]  (ссылка на /my/tickets/:id)        │
│  [Скачать QR ->]                                            │
│  [← Вернуться к афише]                                     │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## SSR / Caching Strategy

| Страница | Стратегия | TTL | Обоснование |
|----------|-----------|-----|-------------|
| `/` (Афиша) | ISR | 60 сек | Каталог меняется редко; быстрая загрузка |
| `/events/[slug]` | SSR (dynamic) | no-store | Остаток билетов меняется в реальном времени |
| `/events/[slug]/purchase` | SSR + Client | no-store | Создание заказа, платёжные данные |
| `/orders/[orderId]` | SSR + Client | no-store | Polling статуса |
| `/orders/.../success` | SSR | no-store | Unique per order |
| `/categories/[cat]` | ISR | 60 сек | Фильтрованный каталог |
| `/search` | SSR (dynamic) | no-store | Поисковые запросы |
| `/about` | SSG | Build-time | Статическая страница |

### Пример ISR для афиши:

```typescript
// app/page.tsx
export const revalidate = 60; // ISR: обновлять каждые 60 сек

async function HomePage() {
  const events = await fetch(`${API_URL}/events/public`, {
    next: { revalidate: 60 },
  }).then(r => r.json());

  return <EventGrid events={events.data} />;
}
```

### Пример SSR для страницы мероприятия:

```typescript
// app/events/[slug]/page.tsx
export const dynamic = 'force-dynamic'; // Всегда SSR — актуальный остаток

async function EventPage({ params }: Props) {
  const event = await fetch(`${API_URL}/events/public/${params.slug}`, {
    cache: 'no-store', // Без кэша — актуальные данные
  }).then(r => r.json());

  return <EventView event={event} />;
}
```

---

## SEO Strategy

### Структурированные данные (JSON-LD)

Каждая страница мероприятия содержит JSON-LD для Google Rich Results:

```typescript
// components/events/EventJsonLd.tsx
function EventJsonLd({ event }: { event: PublicEvent }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.title,
    description: event.description,
    startDate: event.startAt,
    endDate: event.endAt,
    location: {
      '@type': 'Place',
      name: event.venue,
      address: event.address,
    },
    image: event.imageUrl,
    organizer: {
      '@type': 'Organization',
      name: event.organizer.displayName,
    },
    offers: event.ticketTypes.map(tt => ({
      '@type': 'Offer',
      name: tt.name,
      price: tt.priceFiat,
      priceCurrency: tt.currency,
      availability: tt.available > 0
        ? 'https://schema.org/InStock'
        : 'https://schema.org/SoldOut',
      url: `${BASE_URL}/events/${event.slug}/purchase?type=${tt.id}`,
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}
```

### Sitemap

```typescript
// app/sitemap.ts
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const events = await fetchAllActiveEvents();

  return [
    { url: BASE_URL, lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    ...events.map(e => ({
      url: `${BASE_URL}/events/${e.slug}`,
      lastModified: e.updatedAt,
      changeFrequency: 'daily' as const,
      priority: 0.8,
    })),
  ];
}
```

### Robots.txt

```typescript
// app/robots.ts
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/orders/', '/api/'] },
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
```

---

## Backend API — Новые публичные endpoints

Для работы frontend потребуются **публичные** endpoints (без JWT):

| Endpoint | Метод | Описание | Кэш |
|----------|-------|----------|-----|
| `/events/public` | GET | Каталог активных ивентов (пагинация, фильтры) | CDN 60s |
| `/events/public/:slug` | GET | Детали мероприятия + ticket_types + venue | no-cache |
| `/events/:id/purchase` | POST | Создать заказ (с seat_id при seatmap) | — |
| `/orders/:id` | GET | Статус заказа (по orderId, без JWT) | no-cache |
| `/orders/:id/confirm-sol` | POST | Подтвердить SOL-оплату | — |
| `/orders/:id/cancel` | POST | Отменить заказ | — |
| `/marketplace/events/:id/listings` | GET | Листинги вторичного рынка | CDN 30s |
| `/events/public/categories` | GET | Список категорий | CDN 300s |
| `/events/public/search` | GET | Поиск по мероприятиям | no-cache |
| `/venues/:id/layout` | GET | JSON-схема зала (секции, ряды, места) | CDN 300s |
| `/venues/:id/seats/availability` | GET | Статусы мест (available/locked/sold) | no-cache, WebSocket |  
| `/venues/:id/seats/lock` | POST | Временная блокировка места (TTL 10 мин) | — |
| `/venues/:id/seats/unlock` | POST | Разблокировать место | — |
| `/admin/venues` | POST | Создать зал (admin, JWT) | — |
| `/admin/venues/:id` | PUT | Обновить схему зала (admin, JWT) | — |

### Модификация таблицы events

Для SEO-friendly URL, афиши и привязки зала нужны дополнительные поля:

```sql
ALTER TABLE events ADD COLUMN slug VARCHAR(255) UNIQUE;
ALTER TABLE events ADD COLUMN category VARCHAR(50);        -- concerts, sports, exhibitions, education, other
ALTER TABLE events ADD COLUMN city VARCHAR(100);
ALTER TABLE events ADD COLUMN address TEXT;
ALTER TABLE events ADD COLUMN coordinates JSONB;            -- { lat: 43.238949, lng: 76.945465 }
ALTER TABLE events ADD COLUMN is_featured BOOLEAN DEFAULT false;
ALTER TABLE events ADD COLUMN tags TEXT[];                   -- для фильтрации и поиска
ALTER TABLE events ADD COLUMN venue_id UUID REFERENCES venues(id); -- привязка к залу (nullable — GA events)
```

---

## Performance & Security

### Performance Targets

| Метрика | Цель | Как достигается |
|---------|------|-----------------|
| LCP (Largest Contentful Paint) | < 2.5s | SSR/ISR, next/image, preload критических ресурсов |
| FID (First Input Delay) | < 100ms | Минимум JS на первом рендере (Server Components) |
| CLS (Cumulative Layout Shift) | < 0.1 | Фиксированные размеры изображений, skeleton loading |
| TTFB | < 200ms | Vercel Edge, ISR, эффективные SQL-запросы |
| Bundle Size (JS) | < 150 KB (gzip) | Server Components, tree shaking, dynamic imports |

### Security (публичные endpoints)

| Угроза | Защита |
|--------|--------|
| **Overselling** | Atomic `minted_count` + reservation TTL (15 мин) |
| **Bots / Scalping** | Rate limiting: 60 req/min per IP на `/purchase` |
| **Replay attacks** | Idempotency key в заказах |
| **XSS** | Server Components (нет `dangerouslySetInnerHTML` кроме JSON-LD), CSP headers |
| **CSRF** | SameSite cookies, CORS whitelist |
| **DDoS** | Vercel Edge firewall, WAF rules |
| **Payment fraud** | Webhook signature verification (Stripe, Kaspi), SOL TX verification |
| **Bot detection** | reCAPTCHA v3 / Turnstile на `/purchase` |

### Rate Limiting

```
POST /events/:id/purchase     → 60 req/min per IP
GET  /orders/:id               → 120 req/min per IP (polling)
GET  /events/public             → 300 req/min per IP (CDN absorbs most)
POST /orders/:id/confirm-sol   → 10 req/min per IP
```

---

## Environment Variables

```bash
# === App ===
NEXT_PUBLIC_API_URL=http://localhost:9000/api/v1      # Backend API
NEXT_PUBLIC_BASE_URL=https://tickets.example.com      # Canonical URL


# === Payments ===
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...
NEXT_PUBLIC_SOLANA_NETWORK=devnet                     # devnet | mainnet-beta
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com

# === Analytics ===
NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX
NEXT_PUBLIC_GTM_ID=GTM-XXXXXXX

# === Security ===
NEXT_PUBLIC_RECAPTCHA_SITE_KEY=6Le...
```

---

## TypeScript Interfaces (Public API)

```typescript
// lib/types.ts

/** Публичное мероприятие (для афиши и детальной страницы) */
interface PublicEvent {
  id: string;
  slug: string;
  title: string;
  description: string;
  venue: string;
  city: string;
  address?: string;
  coordinates?: { lat: number; lng: number };
  startAt: string;       // ISO 8601
  endAt?: string;
  imageUrl?: string;
  category: EventCategory;
  tags: string[];
  isFeatured: boolean;
  organizer: {
    displayName: string;
    avatarUrl?: string;
  };
  ticketTypes: PublicTicketType[];
  resaleEnabled: boolean;
  venueLayout?: VenueLayout;    // null = General Admission (без seatmap)
}

type EventCategory = 'concerts' | 'sports' | 'exhibitions' | 'education' | 'theater' | 'other';

/** Тип билета (публичная проекция) */
interface PublicTicketType {
  id: string;
  name: string;
  description?: string;
  priceSol: number | null;
  priceFiat: number | null;
  currency: string;
  available: number;        // max_supply - minted_count (или Infinity)
  maxSupply: number | null;
  maxEntries: number;
  transferable: boolean;
  sectionIds?: string[];    // привязка к секциям зала (если seatmap)
}

/** Заказ на покупку */
interface PurchaseOrder {
  orderId: string;
  status: 'pending' | 'processing' | 'paid' | 'minting' | 'completed' | 'expired' | 'cancelled' | 'failed';
  paymentStatus: string;
  mintStatus: string;
  expiresAt: string;
  payment: PaymentData;
  seatId?: string;          // выбранное место (если seatmap)
  seatLabel?: string;       // "Ряд 5, Место 12"
}

/** Данные для оплаты (зависят от метода) */
type PaymentData =
  | { method: 'kaspi'; kaspiQrUrl: string; kaspiQrImage: string; amount: number; currency: string }
  | { method: 'stripe'; clientSecret: string; publishableKey: string }
  | { method: 'sol'; recipientWallet: string; amountSol: number; memo: string }
  | { method: 'cloudpayments'; transactionId: string; redirectUrl: string };

/** Листинг вторичного рынка */
interface Listing {
  id: string;
  ticket: {
    type: string;
    seat?: string;
  };
  priceSol: number | null;
  priceFiat: number | null;
  currency: string;
  expiresAt: string;
}

// =========== Venue / Seatmap Types ===========

/** Схема зала — top-level */
interface VenueLayout {
  id: string;
  name: string;                // "Almaty Arena", "Зал А"
  width: number;               // canvas width (logical px)
  height: number;              // canvas height (logical px)
  backgroundImage?: string;    // URL фонового изображения (план зала)
  sections: VenueSection[];
}

/** Секция зала (партер, балкон, VIP-ложа, танцпол) */
interface VenueSection {
  id: string;
  name: string;                // "Партер", "Балкон Л", "VIP"
  type: 'seated' | 'standing'; // seated = конкретные места, standing = GA зона
  color: string;               // цвет секции на карте
  polygon: [number, number][]; // SVG polygon points (outline секции)
  ticketTypeId?: string;       // привязка к ticket_type
  capacity?: number;           // для standing-зон
  rows?: VenueRow[];           // для seated-секций
}

/** Ряд мест в секции */
interface VenueRow {
  id: string;
  label: string;               // "1", "A", "Ряд 15"
  seats: VenueSeat[];
  curve?: number;              // кривизна ряда (0 = прямой, >0 = дуга)
  offsetX: number;             // позиция ряда на canvas
  offsetY: number;
}

/** Индивидуальное место */
interface VenueSeat {
  id: string;
  label: string;               // "12", "A5"
  x: number;                   // позиция на canvas
  y: number;
  status: SeatStatus;
  priceOverride?: number;      // override цены (если отличается от секции)
}

type SeatStatus = 'available' | 'locked' | 'sold' | 'reserved' | 'disabled';

/** Real-time обновление статусов мест */
interface SeatAvailabilityUpdate {
  seatId: string;
  status: SeatStatus;
  lockedUntil?: string;        // ISO 8601, TTL блокировки
}
```

---

## Responsive Design

| Breakpoint | Поведение |
|-----------|-----------|
| **Mobile** (< 640px) | Single column, sticky CTA «Купить» внизу, collapsible описание, bottom sheet для модалок |
| **Tablet** (640–1024px) | 2 колонки на афише, билеты в ряд, sidebar checkout |
| **Desktop** (> 1024px) | 3–4 колонки на афише, sticky sidebar с билетами на странице ивента |

### Mobile-First Wireframe — Страница мероприятия

```
┌────────────────────────┐
│  ← Back                │
│ ┌────────────────────┐ │
│ │   [Hero Image]     │ │
│ └────────────────────┘ │
│                        │
│  DevConf Almaty 2026   │
│  15 июня / Arena         │
│  через 12д 5ч            │
│                        │
│  ▶ Описание            │
│  (collapsed)           │
│                        │
│  ─── Билеты ────────  │
│  ┌──────────────────┐  │
│  │ Standard · 5000₸ │  │
│  │ 180/200 available │  │
│  └──────────────────┘  │
│  ┌──────────────────┐  │
│  │ VIP · 20000₸     │  │
│  │ 45/50 available   │  │
│  └──────────────────┘  │
│                        │
│ ━━━━━━━━━━━━━━━━━━━━━ │
│ [   Купить от 5000₸ →] │ ← sticky bottom CTA
└────────────────────────┘
```

---

## Venue Hall Builder (Конструктор залов / Seatmap)

> Модуль для создания схем залов организатором и визуального выбора мест покупателем.
> Два режима: **Builder** (admin) и **Viewer** (public, покупатель).

### Архитектура модуля

```
  Admin Dashboard (admin/)               Public Frontend (frontend/)
  ─────────────────────────              ──────────────────────────────
  SeatmapBuilder                         SeatmapViewer
  • Drag & drop секций                  • Read-only SVG рендер
  • Добавление рядов/мест               • Клик на место → выбор
  • Привязка ticket_type → section      • Цветовая кодировка статусов
  • Настройка кривизны рядов            • Pinch-zoom + pan (touch)
  • Импорт фона (план зала)             • Real-time доступность (WS)
  • Сохранение в JSON                    • Seat lock на 10 мин
        │                                       │
        ▼                                       ▼
  ┌──────────────────────────────────────────────────┐
  │                Backend API                        │
  │  POST /admin/venues         — создать зал        │
  │  PUT  /admin/venues/:id     — обновить схему     │
  │  GET  /venues/:id/layout    — получить JSON      │
  │  GET  /venues/:id/seats/availability — статусы   │
  │  POST /venues/:id/seats/lock  — забронировать    │
  │  WS   /venues/:id/seats/live  — real-time        │
  └──────────────────────────────────────────────────┘
        │
  ┌─────▼───────────────────────────────────────────┐
  │              Database                            │
  │  venues         — зал (JSON layout)             │
  │  venue_seats    — индивидуальные места           │
  │  seat_locks     — временные блокировки (Redis)   │
  └─────────────────────────────────────────────────┘
```

### Модель данных

```sql
-- Залы (схемы мест)
CREATE TABLE venues (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id  UUID NOT NULL REFERENCES organizers(id),
  name          VARCHAR(255) NOT NULL,          -- "Almaty Arena — Главный зал"
  layout        JSONB NOT NULL,                 -- VenueLayout JSON (секции, ряды, координаты)
  total_seats   INTEGER NOT NULL DEFAULT 0,     -- кэшированное общее количество мест
  width         INTEGER NOT NULL DEFAULT 1000,  -- canvas width
  height        INTEGER NOT NULL DEFAULT 600,   -- canvas height
  background_url TEXT,                          -- URL плана зала
  is_template   BOOLEAN DEFAULT false,          -- шаблон для переиспользования
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_venues_organizer ON venues(organizer_id);

-- Индивидуальные места (денормализовано из layout для быстрых запросов)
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

-- Привязка event → venue + статусы мест per event
CREATE TABLE event_seats (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  venue_seat_id UUID NOT NULL REFERENCES venue_seats(id),
  status        VARCHAR(20) DEFAULT 'available', -- available | locked | sold | reserved | disabled
  locked_by     UUID,                            -- order_id при lock
  locked_until  TIMESTAMPTZ,                     -- TTL блокировки
  ticket_id     UUID REFERENCES tickets(id),     -- привязка к билету после покупки

  UNIQUE(event_id, venue_seat_id)
);

CREATE INDEX idx_event_seats_event ON event_seats(event_id);
CREATE INDEX idx_event_seats_status ON event_seats(event_id, status);
CREATE INDEX idx_event_seats_locked ON event_seats(locked_until) WHERE status = 'locked';
```

### Seat Lock Flow (конкурентный доступ)

При высоких нагрузках (горячие продажи) используем **Redis + DB** для блокировки мест:

```
Покупатель A                  Redis                    PostgreSQL
    │                          │                          │
    │── click seat 5-12 ──────▶│                          │
    │                    SET seat:evt:5-12               │
    │                    NX EX 600                       │
    │                    (set if not exists,             │
    │                     expire in 10 min)              │
    │◀── OK (locked) ────────│                           │
    │                          │──── UPDATE event_seats ──▶│
    │                          │     status='locked'       │
    │                          │     locked_until=+10min   │
    │                          │                           │
    │── purchase ─────────────────────────────────────────▶│
    │                                   UPDATE event_seats │
    │                                   status='sold'      │
    │                          │◀── DEL seat:evt:5-12 ────│
    │                          │                           │

Покупатель B (concurrent)
    │── click seat 5-12 ──────▶│                          │
    │                    SET seat:evt:5-12               │
    │                    NX → FAIL (already locked)      │
    │◀── CONFLICT (locked) ───│                           │
    │   Показать: "Место временно занято"                │
```

### Cron: Разблокировка expired locks

```typescript
@Cron('*/30 * * * * *') // каждые 30 сек
async unlockExpiredSeats(): Promise<void> {
  // 1. DB: вернуть locked → available где locked_until < NOW()
  const unlocked = await this.prisma.eventSeat.updateMany({
    where: { status: 'locked', lockedUntil: { lt: new Date() } },
    data: { status: 'available', lockedBy: null, lockedUntil: null },
  });

  // 2. Broadcast через WebSocket — обновить карту в реальном времени
  if (unlocked.count > 0) {
    this.wsGateway.broadcastSeatUpdates(eventId, unlockedSeats);
  }
}
```

### Публичный SeatmapViewer — UX

```
┌───────────────────────────────────────────────────────────────────┐
│  Выберите место                                     [−] [+] 🔍 │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ │
│                                                                   │
│                         ┌─ СЦЕНА ─┐                              │
│                         └─────────┘                              │
│                                                                   │
│    ╔═══ Партер ═══════════════════════════════════════════╗      │
│    ║  1:  ○ ○ ○ ○ ○ ● ● ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○    ║      │
│    ║  2:  ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ■ ○ ○ ○ ○ ○    ║      │
│    ║  3:  ○ ○ ○ ○ ○ ○ ★ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○    ║      │
│    ║  ...                                                ║      │
│    ╚═════════════════════════════════════════════════════╝      │
│                                                                   │
│    ╔═══ Балкон Л ═══╗              ╔═══ Балкон П ═══╗           │
│    ║ ○ ○ ○ ○ ○ ○ ○  ║              ║ ○ ○ ○ ○ ○ ○ ○  ║           │
│    ║ ○ ○ ○ ○ ○ ○ ○  ║              ║ ○ ○ ○ ○ ○ ○ ○  ║           │
│    ╚═════════════════╝              ╚═════════════════╝           │
│                                                                   │
│  ─── Легенда ─────────────────────────────────────────────────── │
│  ○ Свободно   ● Занято (продано)   ■ Заблокировано   ★ Вы       │
│  ─── Выбрано ─────────────────────────────────────────────────── │
│  Ряд 3, Место 7 · Партер · 5,000 ₸                              │
│                                                                   │
│  [   Перейти к оплате →   ]                                      │
└───────────────────────────────────────────────────────────────────┘
```

### Admin SeatmapBuilder — UX

```
┌───────────────────────────────────────────────────────────────────┐
│  Конструктор зала: Almaty Arena                      [Сохранить] │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ │
│                                                                   │
│  ┌──── Toolbar ────────────────────────────────┐                 │
│  │ [+ Секция] [+ Ряд] [↺ Undo] [↻ Redo]      │                 │
│  │ [📐 Сетка] [🖼 Фон] [🗑 Удалить]           │                 │
│  └─────────────────────────────────────────────┘                 │
│                                                                   │
│  ┌──── Canvas (drag & drop) ───────────────────────────────────┐│
│  │                 ┌─ СЦЕНА ─┐                                  ││
│  │                 └─────────┘                                  ││
│  │  [Партер]  drag → resize → assign ticket_type               ││
│  │  [Балкон]  drag → place → set rows × seats                  ││
│  │  [VIP]     drag → set capacity (standing)                   ││
│  └──────────────────────────────────────────────────────────────┘│
│                                                                   │
│  ┌──── Properties Panel ───────────────────────────────────────┐│
│  │  Секция: Партер                                              ││
│  │  Тип: ○ С местами  ● Стоящая зона                           ││
│  │  Ticket Type: [Standard ▼]                                   ││
│  │  Рядов: [20]  Мест в ряду: [30]                             ││
│  │  Кривизна: [────●───────] 0.3                               ││
│  │  Цвет: [#7C3AED]                                            ││
│  └──────────────────────────────────────────────────────────────┘│
│                                                                   │
│  Всего мест: 680  │  Секций: 3  │  Сохранено                    │
└───────────────────────────────────────────────────────────────────┘
```

### Принципы реализации SeatmapViewer

| Аспект | Решение |
|--------|---------|
| **Рендер** | SVG (не Canvas) — лучше для SEO, accessibility, стилизации |
| **Масштабирование** | CSS `transform: scale()` + `translate()`, touch events для pinch-zoom |
| **Производительность** | Виртуализация: рендерить только видимые места (viewport culling) |
| **Залы > 5000 мест** | Server-side pre-render SVG + client hydration; группировка по секциям |
| **Real-time** | WebSocket: подписка на `venue:{venueId}:seats` канал, дельта-обновления |
| **Mobile** | Отдельный touch handler: tap = select, pinch = zoom, свайп = pan |
| **Accessibility** | Keyboard navigation (Arrow keys), ARIA labels на каждом месте |
| **Большие залы** | MiniMap компонент — маленькая копия зала в углу для навигации |
| **SVG vs Canvas** | SVG для залов до 5000 мест (лучше SEO/a11y); для залов 5000+ рассмотреть Canvas с offscreen rendering или SVG `<use>` references |

> **Redlock:** в MVP используем одиночный Redis для seat locks (`SET NX EX`). В production с Redis Cluster → использовать Redlock алгоритм или hash tags `{eventId}` для per-event partition affinity.

---

## Error Handling Strategy

### Client-side

| Сценарий | Поведение |
|----------|-----------|
| Backend 500 | `error.tsx` → "Что-то пошло не так", кнопка "Обновить", Sentry alert |
| Backend timeout / offline | Retry с exponential backoff (1s, 2s, 4s), после 3 попыток → "Нет связи" |
| 404 страница | `not-found.tsx` → "Страница не найдена", ссылка на афишу |
| Билеты sold out | Показать "Все билеты проданы", предложить подписку на уведомления |
| Место занято (409) | Toast "Место занято", fade-out место на seatmap, retry → выбрать другое |
| Заказ expired | Redirect на страницу ивента, Toast "Время заказа истекло" |
| Payment failed | Показать ошибку, кнопка "Попробовать снова", не создавать новый order |
| WebSocket disconnect | Exponential backoff (1s → 30s max), full state sync при reconnect |

### Server-side

| Сценарий | Поведение |
|----------|-----------|
| Backend недоступен (SSR) | Static fallback page с `fallback: 'blocking'`, Sentry alert |
| Solana RPC down | Mint → BullMQ retry (3 попытки, exp backoff), order status: "minting" |
| Redis down | Fallback на DB-only seat locking (медленнее, но работает) |
| Payment gateway timeout | Order остаётся pending, webhook обработает позже |

### CDN Invalidation

| Событие | Действие |
|---------|----------|
| Event activated (draft → active) | `revalidatePath('/events/[slug]')` + `revalidateTag('events-catalog')` |
| Event sold out | `revalidatePath('/events/[slug]')` |
| Event cancelled | `revalidatePath('/events/[slug]')` + `revalidateTag('events-catalog')` |
| Горячие продажи (hot events) | Уменьшить ISR TTL до `10 сек` (конфигурируется per-event) |

### Order Status: Polling → WebSocket Migration Path

| Фаза | Механизм | Нагрузка (10k orders) |
|------|---------|----------------------|
| **MVP** | Polling GET `/orders/:id` каждые 3 сек | ~3,333 req/sec |
| **v2** | Long polling (30 сек timeout) | ~333 req/sec |
| **v3** | SSE (Server-Sent Events) per order | WS connection per active order |

## High-Load Architecture (Высоконагруженная система)

> Архитектура рассчитана на пиковые нагрузки: старт продаж горячих мероприятий (10k+ одновременных покупателей).
> **Полная спецификация высоконагруженной архитектуры:** [11-performance.md](./11-performance.md) §Purchase Flow.
> Ключевые решения: Fastify adapter, Redis-first seat locking, service isolation (catalog/purchase/workers), CDN + ISR для каталога.

### Профиль нагрузки

| Сценарий | RPS | Concurrency | Duration |
|----------|-----|-------------|----------|
| Обычные продажи | 50-100 | 200 | постоянно |
| Горячие продажи (старт) | **10,000+** | 50,000 | 5-15 мин |
| Страница ивента (flash sale) | **10,000+** | 50,000 | Все на одной странице |
| Seatmap availability (initial) | **10,000+** | 50,000 | Первые 30 сек → WS |
| Seat lock (пик) | **10,000+** | 50,000 | Первые 10 сек |
| Афиша (каталог) | **10,000+** | 50,000 | CDN (ISR 10s) |

### Уровни масштабирования

```
  Level 0: Single Instance (MVP)           Level 2: Horizontal Scaling (Production)
  ─────────────────────────────            ──────────────────────────────────────────
                                          
  [CDN] → [Next.js] → [NestJS] → [PG]    [CDN/Edge] → [Next.js ×3] → [LB]
                                                                         │
                                                            ┌────────────┤────────────┐
                                                            │            │            │
                                                        [NestJS ×3]  [NestJS ×3]  [NestJS ×3]
                                                        (purchase)   (events)    (verify)
                                                            │            │            │
                                                            └────────┬───┘────────────┘
                                                                     │
                                                          ┌─────────┼──────────┐
                                                          │         │          │
                                                        [Redis]  [PG RW]   [PG RO ×2]
                                                        cluster  primary   replicas
                                                          │
                                                        [BullMQ]
                                                        workers ×3
```

### CDN и Edge (Level 0 — MVP)

| Ресурс | Стратегия | TTL |
|--------|-----------|-----|
| Афиша (`/`) | ISR (Vercel) | 60 сек |
| Страница ивента | SSR → Edge Cache с `stale-while-revalidate` | 5 сек (hot), 60 сек (normal) |
| Seatmap layout JSON | CDN cache + ETag | 300 сек |
| Seatmap availability | No cache, WebSocket | real-time |
| Статика (JS, CSS, images) | Immutable CDN | 1 год |
| API responses (GET) | `Cache-Control: s-maxage=5, stale-while-revalidate=30` | 5 сек |

### Backend Scaling (Level 2)

#### Connection Pooling

```typescript
// prisma/schema.prisma — production
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
  // PgBouncer в transaction mode
  // postgresql://user:pwd@pgbouncer:6432/db?pgbouncer=true
}
```

| Компонент | Pool Size | Обоснование |
|-----------|-----------|-------------|
| PgBouncer → PG | 100 connections | Мультиплексирование для 3+ backend instances |
| NestJS → PgBouncer | 10 per instance | 3 instances × 10 = 30 active |
| Redis | 50 connections | Seat locks, caching, BullMQ |

#### Redis Architecture

```
Redis Cluster (3 nodes)
├── Seat Locks:     SET seat:{eventId}:{seatId} NX EX 600
├── Ticket Cache:   HSET tickets:{eventId} {ticketId} {status-json}
├── Rate Limiting:  INCR ratelimit:{ip}:{endpoint} EX 60
├── Nonce Cache:    SET nonce:{value} 1 EX 300
├── Session Data:   SET session:{orderId} {order-json} EX 900
└── BullMQ Queues:  mint-queue, email-queue, notification-queue
```

#### Queue-Based Processing (BullMQ)

```
                 HTTP Request                    Background Workers
                 ────────────                    ──────────────────
  POST /purchase → Order created ──▶ mint-queue ──▶ MintWorker ×3
                   (sync: ~50ms)      (async)      - Mint NFT on Solana
                                                    - 3 retry, exp backoff
                                                    - Update order status
                                                    - Emit WS event

  Webhook /kaspi  → Payment confirmed ─▶ mint-queue (same)

  POST /tickets/mint → Mint requested ─▶ mint-queue
                                       ─▶ email-queue ──▶ EmailWorker
                                                          - Send ticket link
                                                          - Non-blocking
```

### Database Optimization

#### Read Replicas

```
  Write Operations (primary)              Read Operations (replicas)
  ──────────────────────────             ────────────────────────────
  • POST /purchase (order)               • GET /events/public (catalog)
  • POST /verify (mark used)             • GET /events/:slug (details)
  • UPDATE seat locks                    • GET /orders/:id (status poll)
  • INSERT scan_logs                     • GET /venues/:id/layout
  • NFT mint → update ticket             • GET /venues/:id/availability
```

#### Hot-Path Optimization (покупка)

```typescript
// Atomic seat reservation — оптимистичная блокировка
async reserveSeat(eventId: string, seatId: string, orderId: string): Promise<boolean> {
  // 1. Redis: попытка lock (O(1), ~1ms)
  const locked = await this.redis.set(
    `seat:${eventId}:${seatId}`,
    orderId,
    'NX', 'EX', 600,
  );
  if (!locked) return false; // уже занято

  // 2. DB: атомарное обновление (fallback / durability)
  const [updated] = await this.prisma.$queryRaw`
    UPDATE event_seats
    SET status = 'locked', locked_by = ${orderId}::uuid, locked_until = NOW() + INTERVAL '10 minutes'
    WHERE event_id = ${eventId}::uuid
      AND venue_seat_id = ${seatId}::uuid
      AND status = 'available'
    RETURNING id
  `;

  if (!updated) {
    await this.redis.del(`seat:${eventId}:${seatId}`);
    return false;
  }

  // 3. WebSocket: broadcast lock event
  this.wsGateway.broadcastSeatUpdate(eventId, { seatId, status: 'locked' });
  return true;
}
```

#### Индексы для высоких нагрузок

```sql
-- Быстрый поиск свободных мест
CREATE INDEX idx_event_seats_available 
  ON event_seats(event_id) 
  WHERE status = 'available';

-- Быстрая проверка expired locks
CREATE INDEX idx_event_seats_lock_expiry 
  ON event_seats(locked_until) 
  WHERE status = 'locked';

-- Покрывающий индекс для каталога
CREATE INDEX idx_events_catalog 
  ON events(status, start_at, category, city) 
  INCLUDE (slug, title, venue, image_url)
  WHERE status = 'active';

-- Быстрый поиск заказов для polling
CREATE INDEX idx_orders_lookup 
  ON orders(id) 
  INCLUDE (status, payment_status, mint_status, expires_at);
```

### Observability

| Компонент | Инструмент | Метрики |
|-----------|-----------|----------|
| APM | Sentry / Datadog | Response time, error rate, throughput |
| Logs | Structured JSON → Loki/CloudWatch | Request tracing, payment events |
| Metrics | Prometheus + Grafana | RPS, p50/p95/p99 latency, queue depth |
| Alerts | PagerDuty / Telegram Bot | Error rate > 1%, p99 > 2s, queue depth > 1000 |
| Health | `/health` endpoint + uptime monitor | DB connection, Redis, Solana RPC |

### Load Testing Plan

```bash
# k6 сценарий: старт горячих продаж
k6 run --vus 5000 --duration 10m \  
  --env TARGET=https://api.example.com \ 
  scenarios/hot-sale.js

# Цели:
# GET /events/public/:slug     → p99 < 100ms (CDN hit)
# POST /events/:id/purchase    → p99 < 500ms
# POST /venues/:id/seats/lock  → p99 < 100ms
# GET /orders/:id (poll)       → p99 < 50ms
# WS seat updates              → latency < 200ms
```

---

## Инициализация проекта

```bash
npx -y create-next-app@latest ./frontend \
  --typescript \
  --app \
  --src-dir \
  --no-tailwind \
  --eslint \
  --import-alias "@/*"
```

**Структура после init:**

```
frontend/
├── src/
│   ├── app/          # App Router pages
│   ├── components/   # React components
│   ├── lib/          # Utilities, API client, types
│   └── styles/       # CSS Modules, globals
├── public/
├── next.config.ts
├── package.json
└── tsconfig.json
```

---

## Связь с другими документами

| Документ | Что использует frontend |
|----------|------------------------|
| [02-architecture.md](./02-architecture.md) | Общая схема системы, стек |
| [03-data-model.md](./03-data-model.md) | orders, payments, ticket_types, events, venues |
| [04-api-reference.md](./04-api-reference.md) | REST endpoints, request/response |
| [06-user-flows.md](./06-user-flows.md) | Flow 6 (покупка), Flow 7 (marketplace) |
| [11-performance.md](./11-performance.md) | Webhook idempotency, queue minting, load testing |
| [12-payments-and-marketplace.md](./12-payments-and-marketplace.md) | Payment orchestrator, Kaspi, Stripe, SOL flows |
| [13-design-system.md](./13-design-system.md) | CSS Variables, компоненты, Flow D |
| [15-ai-playbook.md](./15-ai-playbook.md) | Сессии для поэтапной разработки |
