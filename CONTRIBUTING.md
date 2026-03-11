# Contributing to Solana Ticketing Kit

Thank you for your interest in contributing! This guide will help you get started.

## Prerequisites

| Tool       | Version | Notes                          |
| ---------- | ------- | ------------------------------ |
| Node.js    | 20+     | [nodejs.org](https://nodejs.org) |
| pnpm       | 8+      | `npm i -g pnpm`               |
| PostgreSQL | 16+     | Docker or [Neon](https://neon.tech) |
| Redis      | 7+      | Docker or managed              |
| Solana CLI | latest  | [Install guide](https://docs.solana.com/cli/install-solana-cli-tools) |

## Local Setup

```bash
# 1. Fork & clone
git clone https://github.com/<your-fork>/crypto-ticketing.git
cd crypto-ticketing

# 2. Backend
cd backend
pnpm install
cp .env.example .env          # fill in your values
pnpm exec prisma migrate dev  # apply migrations
pnpm seed                     # seed demo data
pnpm start:dev                # http://localhost:9000

# 3. Frontend (public site)
cd ../frontend
pnpm install
cp .env.example .env.local
pnpm dev                      # http://localhost:3001

# 4. Admin dashboard
cd ../admin
pnpm install
cp .env.example .env.local
pnpm dev                      # http://localhost:3000
```

## Code Style

- **TypeScript** — strict mode, no `any`
- **Styling** — Vanilla CSS with CSS Modules and CSS Variables (no Tailwind)
- **Backend** — NestJS conventions: one module per feature, Prisma for DB, class-validator for DTOs
- **Commits** — [Conventional Commits](https://www.conventionalcommits.org/):
  `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`

## Pull Request Process

1. **Fork** the repository and create a feature branch:
   ```bash
   git checkout -b feat/my-feature
   ```
2. **Make changes** — keep PRs focused on a single concern.
3. **Test** — ensure builds pass in all affected packages:
   ```bash
   cd backend && pnpm build && pnpm test
   cd ../frontend && pnpm build
   cd ../admin && pnpm build
   ```
4. **Commit** using conventional commit messages.
5. **Open a PR** against `main` with a clear description.
6. **Link relevant docs** — reference files in `docs/` when applicable
   (e.g., "Implements architecture from `docs/02-architecture.md`").

## Project Documentation

Detailed technical docs live in the [`docs/`](./docs/) directory:

| Document | Topic |
| -------- | ----- |
| [01-overview.md](docs/01-overview.md) | Project overview and mission |
| [02-architecture.md](docs/02-architecture.md) | System architecture |
| [03-data-model.md](docs/03-data-model.md) | Database schema |
| [04-api-reference.md](docs/04-api-reference.md) | REST & WebSocket API |
| [05-qr-and-anti-fraud.md](docs/05-qr-and-anti-fraud.md) | QR signing and anti-fraud |
| [06-user-flows.md](docs/06-user-flows.md) | End-to-end user flows |
| [11-performance.md](docs/11-performance.md) | Performance optimization |
| [12-payments-and-marketplace.md](docs/12-payments-and-marketplace.md) | Payments integration |

## Reporting Issues

Please use the [issue templates](.github/ISSUE_TEMPLATE/) for bug reports and feature requests.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
