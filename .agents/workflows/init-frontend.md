---
description: Initialize the public frontend (Next.js) for ticket purchasing
---
// turbo-all

# Initialize Public Frontend

Follow these exact steps:

1. Read required docs before starting:
```
docs/17-frontend-primary-market.md — page map, architecture, TypeScript interfaces
docs/13-design-system.md — design tokens, components, typography
docs/04-api-reference.md — API endpoints (public + wallet)
```

2. Create Next.js project:
```bash
cd /Users/pavelkrayev/Desktop/WORK/WIZICO/Проекты/r&d/crypto-ticketing/frontend
npx -y create-next-app@latest . --typescript --app --src-dir --no-tailwind --eslint --import-alias "@/*" --use-pnpm
```

3. Install dependencies:
```bash
pnpm add qrcode react-hook-form zod @hookform/resolvers
pnpm add -D @types/qrcode
```

4. Add Google Font (Inter) to `src/app/layout.tsx`:
```typescript
import { Inter } from 'next/font/google'
const inter = Inter({ subsets: ['latin', 'cyrillic'] })
```

5. Create global CSS from docs/13-design-system.md:
- Copy all CSS Variables (design tokens) to `src/styles/globals.css`
- Dark mode by default
- Light mode via `[data-theme="light"]`

6. Create file structure:
```
src/
  app/
    layout.tsx             — Root layout (Inter, CSS Variables, dark mode)
    page.tsx               — Афиша (ISR, revalidate: 60)
    events/[slug]/page.tsx — Страница мероприятия (SSR)
    not-found.tsx          — Custom 404
    error.tsx              — Global error boundary
  components/
    ui/
      Button.tsx           — variants: primary, secondary, ghost, danger
      Badge.tsx            — status badges
      Skeleton.tsx         — loading skeleton
      Spinner.tsx          — loading spinner
    layout/
      Header.tsx           — логотип + поиск + навигация
      Footer.tsx           — ссылки, копирайт
  lib/
    api.ts                 — fetch-обёртка (NEXT_PUBLIC_API_URL)
    types.ts               — interfaces из docs/17-frontend-primary-market.md
    config.ts              — ENV variables
    formatters.ts          — formatPrice(), formatDate(), truncateAddress()
  styles/
    globals.css            — CSS Variables
```

7. Create `.env.local`:
```
NEXT_PUBLIC_API_URL=http://localhost:9000/api/v1
```

8. Set dev port to 3001 (3000 is used by admin):
Add to `package.json` scripts: `"dev": "next dev -p 3001"`

9. Verify it builds:
```bash
pnpm build
```

10. Start dev server:
```bash
pnpm dev
```
