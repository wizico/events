# 9. Grant Proposal — Superteam KZ

## Название проекта

**Solana Ticketing Kit** — Open-source инфраструктура для электронных билетов на Solana

---

## Краткое описание (1 абзац)

Open-source Solana Ticketing Kit предоставляет полный набор инструментов для создания систем электронных билетов: минт NFT-билетов, верификация на входе, защита от мошенничества, и готовые reference-приложения (панель организатора, мобильный сканер, кошелёк участника). Kit позволяет любой команде запустить блокчейн-ticketing за 15 минут, делая Solana доступной для индустрии мероприятий в Казахстане и Центральной Азии.

---

## Проблема

1. **Поддельные билеты** — до 12% билетов на вторичном рынке являются подделками
2. **Непрозрачность перепродажи** — организаторы не контролируют вторичный рынок
3. **Высокие комиссии платформ** — до 15-25% от стоимости билета
4. **Отсутствие стандарта** — каждая команда строит с нуля, нет reusable tooling для Solana ticketing
5. **Локальный рынок** — в Казахстане нет ни одного решения для ticket-on-chain

---

## Решение

Открытый инфраструктурный набор, состоящий из:

| Компонент | Технология | Описание |
|-----------|------------|----------|
| `ticketing-kit` | TypeScript | Core library: mint, verify, QR format helpers |
| `verifier-api` | NestJS | Backend: verify, mark used, audit logs |
| `organizer-dashboard` | Next.js | Web-панель организатора |
| `gate-scanner` | Expo (React Native) | Мобильный сканер QR на входе |
| `frontend/` `/my/*` | Next.js SSR | Личный кабинет (мои билеты, QR) |
| `docs` | Markdown | Полная документация + quickstart |

### Архитектурное решение

- **On-chain:** NFT через Metaplex — право владения билетом
- **Off-chain:** PostgreSQL — операционные данные (атомарный verify + mark-used)
- **Anti-fraud:** Подписанные QR-коды (Ed25519), nonce, rate limiting, audit log
- **Доступность:** Custodial wallet для участников без крипто-кошельков

---

## Milestones

### M1: Core Kit + Demo Event (Недели 1–2)

| Deliverable | Описание |
|-------------|----------|
| `ticketing-kit` library | Mint helpers, verify helpers, QR format spec |
| Verifier API | Endpoints: atomic verify, events, tickets, QR generation |
| Organizer Dashboard | Create event, add ticket types, mint tickets (devnet) |
| Demo scenario | 1 ивент → 10 билетов (mix: custodial + self-custody) → верификация |

**Критерий приёмки:** Организатор создаёт ивент, минтит 10 билетов (включая custodial), каждый успешно верифицируется атомарно.

### M2: Gate Scanner + Hardened Verification (Недели 3–4)

| Deliverable | Описание |
|-------------|----------|
| Gate Scanner (Expo) | Мобильное приложение: камера → QR scan → big green/red screen |
| Signed QR format | Ed25519 подпись payload, nonce, expiration |
| Audit logs | Полный журнал сканирований, фильтрация |
| CSV export | Экспорт scan logs в CSV |

**Критерий приёмки:** Охранник сканирует QR телефоном, получает мгновенный ответ VALID/USED/INVALID. Все сканирования записаны в audit log.

### M3: Pilot + Docs + Deploy Templates (Недели 5–6)

| Deliverable | Описание |
|-------------|----------|
| Pilot event | 1 реальное мероприятие в Казахстане (кружок/воркшоп/митап) |
| Documentation | Полная документация: architecture, API, quickstart, deployment |
| Deploy recipes | Готовые конфиги: Vercel + Render + Neon |
| Attendee Wallet | PWA для просмотра билетов и QR |

**Критерий приёмки:** Пилотное мероприятие с реальными участниками (включая без крипто-кошельков), минимум 20 билетов, полный цикл: минт → QR → scan → valid.

---

## Метрики (обещаемые и выполнимые)

| Метрика | Цель |
|---------|------|
| Пилотных мероприятий в KZ | ≥ 1 |
| Воркшопов / демо-сессий | ≥ 2 |
| Транзакций на devnet (mint + verify) | ≥ 200 |
| GitHub stars | ≥ 50 |
| Команд, форкнувших и запустивших на devnet | ≥ 3 |
| NPM downloads (ticketing-kit) | ≥ 100 |

---

## Команда

| Роль | Описание |
|------|----------|
| **Lead Developer** | Full-stack: NestJS, Next.js, Solana, React Native |
| **Solana Developer** | NFT/cNFT minting, Metaplex integration |
| **Designer** | UI/UX для dashboard, scanner, wallet |

---

## Бюджет

| Статья | Сумма (USD) | Примечание |
|--------|-------------|------------|
| Development (6 недель) | $6,000 | Core kit + apps + API |
| Infrastructure | $200 | Devnet RPC, hosting, storage |
| Pilot event | $300 | Организация тестового мероприятия |
| Documentation & videos | $500 | Гайды, video tutorials |
| **Итого** | **$7,000** | |

---

## Почему Solana?

1. **Скорость** — 400ms confirmation, идеально для real-time scan на входе
2. **Стоимость** — $0.00025/tx, cNFT ещё дешевле (1000 билетов ≈ $0.01)
3. **Экосистема NFT** — Metaplex, DAS API, marketplace интеграции
4. **Мобильность** — Mobile Wallet Adapter, Phantom Mobile
5. **Комьюнити в KZ** — Superteam Kazakhstan, растущая экосистема

---

## Open Source & Public Good

- **Лицензия:** MIT
- **Репозиторий:** GitHub (public)
- **npm пакет:** `@solana-ticketing/kit` (публичный)
- **Документация:** В репозитории, доступна всем
- **Deployment templates:** Готовые рецепты для самостоятельного запуска

### Переиспользуемость

Любая команда может:
1. Форкнуть репозиторий
2. Следовать quickstart (15 мин)
3. Запустить свою систему билетов на devnet
4. Кастомизировать UI, бизнес-логику, pricing

---

## Roadmap после гранта

| Фаза | Описание | Срок |
|------|----------|------|
| **v1.0** (грант) | Core kit + reference apps + pilot | 6 недель |
| **v1.5** | On-chain `markUsed` (Вариант B), seatmap | +4 недели |
| **v2.0** | Фиатные оплаты + marketplace (спроектировано → [doc 12](./12-payments-and-marketplace.md)) | +6 недель |
| **SaaS** | Dashboard для организаторов, analytics, CRM | +8 недель |

---

## Ссылки

- [Architecture](./02-architecture.md)
- [Data Model](./03-data-model.md)
- [API Reference](./04-api-reference.md)
- [QR & Anti-Fraud](./05-qr-and-anti-fraud.md)
- [Quickstart](./08-quickstart.md)
- [Performance Architecture](./11-performance.md)
- [Payments & Marketplace](./12-payments-and-marketplace.md)
