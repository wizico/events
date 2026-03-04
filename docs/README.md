# 📖 Solana Ticketing Kit — Documentation

> Open-source Solana Ticketing Kit: mint/issue, verify, gate entry, anti-fraud patterns + reference apps.

## What is this?

**Solana Ticketing Kit** — это инфраструктурный набор инструментов с открытым исходным кодом для создания систем электронных билетов на блокчейне Solana. Проект предоставляет полный цикл: от выпуска билетов (NFT/cNFT) до верификации на входе с защитой от мошенничества.

## Documentation Map

| Документ | Описание |
|----------|----------|
| [Overview](./01-overview.md) | Общий обзор проекта, цели и позиционирование |
| [Architecture](./02-architecture.md) | Технологический дизайн и архитектура системы |
| [Data Model](./03-data-model.md) | Модель данных: on-chain и off-chain сущности |
| [API Reference](./04-api-reference.md) | Описание API endpoints (Verifier API, Organizer API) |
| [QR & Anti-Fraud](./05-qr-and-anti-fraud.md) | Формат QR-кодов, подпись payload, защита от fraud |
| [User Flows](./06-user-flows.md) | Пользовательские сценарии: организатор, покупатель, охрана |
| [Deployment](./07-deployment.md) | Рецепты деплоя: Vercel + Render/Fly + Postgres |
| [Quickstart](./08-quickstart.md) | Как запустить за 15 минут |
| [Grant Proposal](./09-grant-proposal.md) | Структура заявки для Superteam KZ grants |
| [Roadmap](./10-roadmap.md) | Roadmap: от MVP до коммерческого продукта |
| [Performance](./11-performance.md) | High-performance architecture: 10k+ RPS, масштабирование |
| [Payments & Marketplace](./12-payments-and-marketplace.md) | Продажа, оплата (SOL/fiat), вторичный рынок |
| [Design System](./13-design-system.md) | Дизайн-система, компоненты, UI/UX flows |
| [Solana RPC](./14-solana-rpc.md) | RPC стратегия, провайдеры, failover, деплой |
| [AI Playbook](./15-ai-playbook.md) | 21 промпт для полной AI-разработки продукта |

## Quick Links

- **Monorepo root**: [`/`](../)
- **Backend (Verifier API)**: [`/backend`](../backend/)
- **Admin (Organizer Dashboard)**: [`/admin`](../admin/)
- **Mobile (Gate Scanner)**: [`/mobile`](../mobile/)
