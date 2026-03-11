<p align="center">
  <img src=".github/banner.png" alt="Solana Ticketing Kit" width="800" />
</p>

<p align="center">
  <strong>Open-source NFT ticketing infrastructure on Solana</strong>
</p>

<p align="center">
  <a href="https://github.com/wizico/events/actions"><img src="https://github.com/wizico/events/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-strict-blue.svg" alt="TypeScript" /></a>
  <a href="https://solana.com/"><img src="https://img.shields.io/badge/Solana-devnet%20%7C%20mainnet-9945FF.svg" alt="Solana" /></a>
</p>

---

## What is this?

**Solana Ticketing Kit** is a full-stack, open-source toolkit for issuing, selling, and verifying NFT-based event tickets on Solana. It provides everything you need to run a production ticketing system — from minting and payments to gate scanning and anti-fraud verification.

**Live demo:** [events.wizico.tech](https://events.wizico.tech) | **Admin panel:** [admin-events.wizico.tech](https://admin-events.wizico.tech)

## Features

- **NFT Tickets** — each ticket is a Solana NFT (Metaplex Token Metadata) with cryptographic proof of authenticity
- **Atomic Verification** — verify + mark-used in a single database transaction, zero race conditions across multiple gates
- **Signed QR Codes** — Ed25519-signed QR payloads with nonce and 5-minute expiration to prevent replay and forgery
- **Custodial Wallets** — zero-barrier entry for non-crypto users; backend creates AES-256-GCM encrypted wallets automatically
- **Interactive Seat Maps** — venue hall builder with section/row/seat management and real-time seat locking via Redis + WebSocket
- **Multi-Gateway Payments** — pluggable payment orchestrator supporting Stripe, Kaspi QR, CloudPayments, and native SOL
- **Queue-Based Minting** — BullMQ-powered async minting pipeline for high-throughput NFT issuance
- **Gate Scanner App** — Expo React Native app with camera QR scanning, haptic feedback, and offline fallback
- **Real-Time Dashboard** — WebSocket-powered live scan feed with per-gate statistics
- **Self-Service Onboarding** — organizer registration, email verification, event management
- **i18n** — English, Russian, and Kazakh language support (frontend)
- **Anti-Fraud** — rate limiting, scan audit log, webhook signature verification, encrypted key storage

## Architecture

```
                        ┌─────────────────────────┐
                        │    SOLANA BLOCKCHAIN     │
                        │  NFT Mint + Metadata     │
                        └───────────┬─────────────┘
                                    │
                        ┌───────────┴─────────────┐
                        │   Backend (NestJS)       │
                        │                          │
                        │  REST API + WebSocket    │
                        │  Prisma + PostgreSQL     │
                        │  Redis + BullMQ          │
                        └─┬────────┬──────────┬───┘
                          │        │          │
               ┌──────────┘        │          └──────────┐
               │                   │                     │
    ┌──────────▼──────┐  ┌────────▼────────┐  ┌────────▼────────┐
    │  Frontend       │  │  Admin Panel    │  │  Gate Scanner   │
    │  (Next.js)      │  │  (Next.js)      │  │  (Expo RN)      │
    │                 │  │                 │  │                 │
    │  Public catalog │  │  Organizer      │  │  Camera QR scan │
    │  Checkout       │  │  dashboard      │  │  Haptic + sound │
    │  Personal cab.  │  │  Live scan feed │  │  Offline mode   │
    └─────────────────┘  └─────────────────┘  └─────────────────┘
```

## Tech Stack

| Layer      | Technology                               |
| ---------- | ---------------------------------------- |
| Blockchain | Solana (devnet / mainnet-beta)            |
| NFT        | Metaplex Token Metadata                  |
| Backend    | NestJS, Prisma, PostgreSQL, Redis, BullMQ |
| Frontend   | Next.js 15 (App Router, SSR)             |
| Admin      | Next.js (App Router)                     |
| Scanner    | Expo (React Native)                      |
| Payments   | Stripe, Kaspi QR, CloudPayments, SOL     |
| Auth       | JWT (email/password + role-based access)  |
| Styling    | Vanilla CSS (CSS Modules + CSS Variables) |
| Language   | TypeScript (strict mode)                 |

## Quick Start

### Prerequisites

- Node.js 20+, pnpm 8+
- PostgreSQL 16+, Redis 7+
- Solana CLI (for devnet operations)

### 1. Clone

```bash
git clone https://github.com/wizico/events.git
cd events
```

### 2. Backend

```bash
cd backend
pnpm install
cp .env.example .env        # fill in your database URL, JWT secret, Solana keys
pnpm exec prisma migrate dev
pnpm seed
pnpm start:dev              # API at http://localhost:9000
```

### 3. Frontend

```bash
cd frontend
pnpm install
cp .env.example .env.local
pnpm dev                    # http://localhost:3001
```

### 4. Admin Panel

```bash
cd admin
pnpm install
cp .env.example .env.local
pnpm dev                    # http://localhost:3000
```

### 5. Verify

Open http://localhost:9000/api/v1/health — you should see `{ "status": "ok" }`.

## Project Structure

```
crypto-ticketing/
├── backend/          # NestJS — API, auth, minting, payments, verification
├── frontend/         # Next.js — public event catalog, checkout, personal cabinet
├── admin/            # Next.js — organizer dashboard, live scan feed
├── mobile/           # Expo React Native — gate scanner app
└── docs/             # Technical documentation (16 files)
```

## Documentation

Detailed technical documentation lives in [`docs/`](docs/):

| Document                           | Topic                              |
| ---------------------------------- | ---------------------------------- |
| [Overview](docs/01-overview.md)    | Project mission and scope          |
| [Architecture](docs/02-architecture.md) | System architecture and security |
| [Data Model](docs/03-data-model.md) | Database schema (Prisma)          |
| [API Reference](docs/04-api-reference.md) | REST & WebSocket endpoints    |
| [QR & Anti-Fraud](docs/05-qr-and-anti-fraud.md) | Signed QR, nonce, replay prevention |
| [User Flows](docs/06-user-flows.md) | End-to-end user journeys          |
| [Deployment](docs/07-deployment.md) | Production deployment guide       |
| [Quick Start](docs/08-quickstart.md) | Step-by-step setup               |
| [Performance](docs/11-performance.md) | Optimization for 10k+ RPS       |
| [Payments](docs/12-payments-and-marketplace.md) | Payment integration        |
| [Design System](docs/13-design-system.md) | UI components and tokens      |
| [Solana RPC](docs/14-solana-rpc.md) | RPC failover and configuration    |

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for setup instructions, code style guidelines, and the PR process.

## License

[MIT](LICENSE) — free for personal and commercial use.
