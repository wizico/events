---
description: Initialize the backend project from scratch
---

# Initialize Backend

Follow these exact steps:

1. Read required docs before starting:
```
docs/02-architecture.md — understand the system architecture
docs/03-data-model.md — understand all 10 database tables
docs/04-api-reference.md — understand all API endpoints
docs/14-solana-rpc.md — understand RPC connection strategy
```

2. Create NestJS project:
```bash
cd /Users/pavelkrayev/Desktop/WORK/WIZICO/Проекты/r&d/crypto-ticketing/backend
npx -y @nestjs/cli new . --package-manager pnpm --skip-git --strict
```

3. Install core dependencies:
```bash
pnpm add @nestjs/config @nestjs/schedule @nestjs/bullmq
pnpm add @prisma/client @solana/web3.js @metaplex-foundation/js
pnpm add tweetnacl bs58 class-validator class-transformer
pnpm add bullmq ioredis uuid
pnpm add -D prisma @types/uuid jest @nestjs/testing
```

4. Initialize Prisma:
```bash
npx prisma init --datasource-provider postgresql
```

5. Create the Prisma schema from docs/03-data-model.md:
- All 10 tables: organizers, events, ticket_types, tickets, scan_logs, custodial_wallets, orders, payments, listings, resale_policies
- Use UUID for all IDs
- Use DateTime for timestamps
- Add all indexes as documented

6. Create the module structure:
```
src/
  modules/
    auth/           — JWT authentication
    events/         — Event CRUD
    tickets/        — Ticket minting, verification
    verify/         — POST /verify (atomic)
    payments/       — Payment orchestration
    marketplace/    — Secondary market
    solana/         — RPC connection, NFT minting
  common/
    guards/         — JwtAuthGuard
    interceptors/   — TransformInterceptor
    filters/        — HttpExceptionFilter
    decorators/     — CurrentUser, etc.
  config/
    solana.config.ts
    app.config.ts
```

7. Create SolanaConnectionService from docs/14-solana-rpc.md:
- Multi-RPC failover
- Health check
- Configurable via env vars

8. Run Prisma migration:
```bash
npx prisma migrate dev --name init
```

9. Verify build:
```bash
pnpm build
```

10. Start dev server:
```bash
pnpm start:dev
```
