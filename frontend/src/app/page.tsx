import type { Metadata } from 'next';
import { Suspense } from 'react';
import { fetchEvents, fetchFeaturedEvents } from '@/lib/api';
import { EventCard } from '@/components/events/EventCard';
import { HeroBanner } from '@/components/events/HeroBanner';
import { CategoryFilter } from '@/components/events/CategoryFilter';
import { LoadMoreButton } from '@/components/events/LoadMoreButton';
import { IconCalendar } from '@/components/icons';
import styles from './page.module.css';

// M1: Removed misleading `revalidate = 60` — this page is dynamic because
// it reads searchParams. Per-fetch revalidation in api.ts handles caching.

export const metadata: Metadata = {
  title: 'Билеты на мероприятия — WIZICO Events',
  description:
    'Покупайте билеты на концерты, спорт, выставки. Цифровые билеты с защитой от подделок.',
  openGraph: {
    title: 'WIZICO Events — Билеты на мероприятия',
    description: 'Цифровые билеты с защитой от подделок',
    images: ['/og-default.jpg'],
  },
};

interface HomePageProps {
  searchParams: Promise<{ category?: string; page?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const { category } = await searchParams;

  // Fetch featured event + event catalog in parallel
  const [featured, catalog] = await Promise.all([
    fetchFeaturedEvents().catch(() => []),
    fetchEvents({
      status: 'active',
      category: category || undefined,
      limit: 12,
    }).catch(() => ({ data: [], total: 0, page: 1, limit: 12 })),
  ]);

  const featuredEvent = featured[0] ?? null;
  const events = catalog.data;

  return (
    <div className={styles.page}>
      {/* Hero Banner */}
      <HeroBanner event={featuredEvent} />

      {/* Events Catalog */}
      <section className={styles.catalog} id="catalog">
        <div className="container">
          <h2 className={styles.sectionTitle}>
            Ближайшие мероприятия
          </h2>

          <div className={styles.filterRow}>
            <Suspense fallback={null}>
              <CategoryFilter />
            </Suspense>
          </div>

          {events.length > 0 ? (
            <>
              <div className="grid-catalog">
                {events.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
              {/* C4: key resets LoadMoreButton state on category change */}
              <LoadMoreButton
                key={category ?? 'all'}
                initialTotal={catalog.total}
                initialLoaded={events.length}
                category={category}
              />
            </>
          ) : (
            <div className={styles.empty}>
              <IconCalendar size={64} />
              <h3 className={styles.emptyTitle}>
                Нет доступных мероприятий
              </h3>
              <p className={styles.emptyText}>
                Скоро здесь появятся новые мероприятия. Следите
                за обновлениями!
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
