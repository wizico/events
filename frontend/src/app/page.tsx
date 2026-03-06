import type { Metadata } from 'next';
import { fetchEvents } from '@/lib/api';
import { EventCard } from '@/components/events/EventCard';
import styles from './page.module.css';

export const revalidate = 60; // ISR: обновлять каждые 60 сек

export const metadata: Metadata = {
  title: 'Билеты на мероприятия — SolanaTickets',
  description:
    'Покупайте билеты на концерты, спорт, выставки. NFT-билеты с защитой от подделок.',
};

export default async function HomePage() {
  let events: Awaited<ReturnType<typeof fetchEvents>>['data'] = [];
  try {
    const result = await fetchEvents({ status: 'active', limit: 12 });
    events = result.data;
  } catch {
    // API unavailable — show empty state
  }

  return (
    <div className={styles.page}>
      {/* Hero Section */}
      <section className={styles.hero}>
        <div className="container">
          <div className={styles.heroContent}>
            <h1 className={styles.heroTitle}>
              Покупайте билеты на лучшие мероприятия
            </h1>
            <p className={styles.heroSubtitle}>
              NFT-билеты на блокчейне Solana — защита от подделок, мгновенная
              доставка, прозрачные цены
            </p>
          </div>
        </div>
      </section>

      {/* Events Grid */}
      <section className={styles.catalog}>
        <div className="container">
          <h2 className={styles.sectionTitle}>Ближайшие мероприятия</h2>

          {events.length > 0 ? (
            <div className="grid-catalog">
              {events.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <svg
                width="64"
                height="64"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <h3 className={styles.emptyTitle}>Нет доступных мероприятий</h3>
              <p className={styles.emptyText}>
                Скоро здесь появятся новые мероприятия. Следите за обновлениями!
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
