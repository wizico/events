# 1. Overview — Solana Ticketing Kit

## Миссия проекта

> "Open-source Solana Ticketing Kit: mint/issue, verify, gate entry, anti-fraud patterns + reference apps (organizer dashboard, attendee wallet view, gate scanner)."

Проект финансируется и позиционируется как **инфраструктурный набор (public good)**, из которого любая команда может собрать собственный продукт для электронной билетизации на Solana.

## Зачем блокчейн для билетов?

| Проблема | Решение на Solana |
|----------|-------------------|
| Поддельные билеты | Билет = NFT, право на вход криптографически верифицируемо |
| Перепродажа по завышенным ценам | Soulbound-like ограничения, royalty enforcement |
| Непрозрачность вторичного рынка | Все переходы on-chain, аудит открыт |
| Зависимость от платформ-монополистов | Open-source kit, self-hosted |
| Высокие комиссии | Solana: ~$0.00025 за транзакцию |

## Целевые рынки

- 🎤 **Музыкальные мероприятия** — концерты, фестивали
- ⚽ **Спорт** — матчи, турниры
- 🏛️ **Музеи и выставки** — входные билеты, абонементы
- 📚 **Образование и кружки** — абонементы, дни открытых дверей
- 🎿 **Туризм и развлечения** — экскурсии, парки

## Структура проекта

```
crypto-ticketing/
├── backend/                     # NestJS — Verifier API + Auth + Mint
├── admin/                       # Next.js — Organizer Dashboard
├── mobile/                      # Expo React Native — Gate Scanner
├── packages/
│   └── ticketing-kit/           # Core library: mint, verify, QR helpers
├── apps/
│   └── attendee-wallet/         # Web PWA — "мой билет" для покупателя
└── docs/                        # Документация и гайды
```

> **Примечание:** основные приложения расположены в корне (`backend/`, `admin/`, `mobile/`). Переиспользуемые пакеты — в `packages/`. Вспомогательные приложения — в `apps/`.

## Ключевые принципы

1. **On-chain ownership, off-chain operations** — право владения билетом подтверждается блокчейном, а операционные данные (used/not used, scan logs) хранятся off-chain для скорости и дешевизны.

2. **Atomic verification** — verify + mark-used происходят в одной DB-транзакции. Нет race condition при нескольких гейтах.

3. **Kit-first, product-second** — всё проектируется как переиспользуемый набор, из которого можно собрать кастомный продукт.

4. **Anti-fraud by default** — подписанные QR (Ed25519), nonce + expiration, rate limiting, audit log встроены в ядро.

5. **Devnet-first** — вся разработка ведётся на Solana devnet, переключение на mainnet — одна переменная окружения.

6. **Без барьера входа** — участники без крипто-кошелька получают custodial wallet автоматически. Phantom/Solflare — опция для продвинутых.

## Стратегия гранта

Проект подходит под грант **Superteam KZ** по нескольким критериям:

- ✅ **Понятный рынок** — ивенты, спорт, музеи, туризм в Казахстане
- ✅ **Быстрая демонстрация** — сканер + "валидно/невалидно" за 2 минуты
- ✅ **Open-source reference** — публичный код, документация, deployment recipes
- ✅ **Местный пилот** — тестирование на реальном мероприятии в KZ
- ✅ **Экосистемная ценность** — другие команды могут форкнуть и запустить
- ✅ **Доступность** — не требует от участника крипто-знаний

## MVP ограничения (что НЕ входит в грантовую фазу)

Для чёткости границ — следующее **не реализуется** в грантовых фазах 1-3, но **полностью спроектировано** в документации:

- ⏳ Self-service покупка билетов (в MVP организатор минтит адресно) → спроектировано в [doc 12](./12-payments-and-marketplace.md)
- ⏳ Фиатные оплаты (Kaspi QR, Stripe, CloudPayments) → спроектировано в [doc 12](./12-payments-and-marketplace.md)
- ⏳ Marketplace / вторичный рынок с royalty и price ceiling → спроектировано в [doc 12](./12-payments-and-marketplace.md)
- ❌ cNFT (Compressed NFTs) → Фаза 4
- ❌ On-chain `markUsed` → Фаза 4
- ❌ Seatmap (визуальный выбор мест) → Фаза 4
