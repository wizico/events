---
description: Initialize the admin dashboard (Next.js)
---

# Initialize Admin Dashboard

1. Read required docs:
```
docs/06-user-flows.md — Flow A (Organizer Dashboard)
docs/13-design-system.md — design tokens, components, wireframes
docs/04-api-reference.md — API endpoints
```

2. Create Next.js project:
```bash
cd /Users/pavelkrayev/Desktop/WORK/WIZICO/Проекты/r&d/crypto-ticketing/admin
npx -y create-next-app@latest . --typescript --app --src-dir --no-tailwind --no-eslint --import-alias "@/*" --use-pnpm
```

3. Install dependencies:
```bash
pnpm add @solana/web3.js @solana/wallet-adapter-react @solana/wallet-adapter-react-ui @solana/wallet-adapter-wallets @solana/wallet-adapter-base
pnpm add swr
pnpm add -D @types/node
```

4. Add Google Font (Inter) to `src/app/layout.tsx`:
```typescript
import { Inter } from 'next/font/google'
const inter = Inter({ subsets: ['latin', 'cyrillic'] })
```

5. Create global CSS from docs/13-design-system.md:
- Copy all CSS Variables (design tokens) to `src/app/globals.css`
- Dark mode by default
- Light mode via `[data-theme="light"]`

6. Create component structure:
```
src/
  components/
    ui/
      Button/
      Card/
      Badge/
      Input/
      Modal/
      Toast/
    features/
      EventCard/
      TicketTypeCard/
      LiveDashboard/
      ScanLogTable/
      MintForm/
  app/
    page.tsx           — Event list
    events/
      [id]/
        page.tsx       — Event detail + ticket types
        mint/page.tsx  — Mint ticket form
        live/page.tsx  — Live scan dashboard
    layout.tsx         — Sidebar + wallet connect
```

7. Verify it builds:
```bash
pnpm build
```

8. Start dev server:
```bash
pnpm dev
```
