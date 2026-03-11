import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { fetchEvents, fetchFeaturedEvents } from '@/lib/api';
import { EventCard } from '@/components/events/EventCard';
import { HeroBanner } from '@/components/events/HeroBanner';
import { CategoryFilter } from '@/components/events/CategoryFilter';
import { LoadMoreButton } from '@/components/events/LoadMoreButton';
import { IconCalendar } from '@/components/icons';
import type { Locale } from '@/i18n/routing';
import styles from './page.module.css';

// M1: Removed misleading `revalidate = 60` — this page is dynamic because
// it reads searchParams. Per-fetch revalidation in api.ts handles caching.

interface HomePageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string; page?: string }>;
}

export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'catalog.hero' });

  return {
    title: `${t('title')} — WIZICO Events`,
    description: t('subtitle'),
    openGraph: {
      title: `WIZICO Events — ${t('title')}`,
      description: t('subtitle'),
      images: ['/og-default.jpg'],
    },
  };
}

export default async function HomePage({ params, searchParams }: HomePageProps) {
  const { locale } = await params;
  const { category } = await searchParams;

  setRequestLocale(locale as Locale);

  const t = await getTranslations({ locale });

  // Fetch featured event + event catalog in parallel
  const [featured, catalog] = await Promise.all([
    fetchFeaturedEvents(locale).catch(() => []),
    fetchEvents({
      status: 'active',
      category: category || undefined,
      limit: 12,
    }, locale).catch(() => ({ data: [], total: 0, page: 1, limit: 12 })),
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
            {t('catalog.hero.title')}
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
                {t('event.noTickets')}
              </h3>
              <p className={styles.emptyText}>
                {t('catalog.hero.subtitle')}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
