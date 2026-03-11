'use client';

import { Link } from '@/i18n/navigation';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { PublicEventDto } from '@/lib/types';
import { useFormatters } from '@/i18n/useFormatters';
import { IconCalendar, IconMapPin } from '@/components/icons';
import styles from './HeroBanner.module.css';

interface HeroBannerProps {
    event: PublicEventDto | null;
}

export function HeroBanner({ event }: HeroBannerProps) {
    const t = useTranslations('catalog.hero');

    // M3: Always render a visually-hidden h1 for SEO, hero event title is h2
    if (!event) {
        return (
            <section className={styles.hero} id="hero-banner">
                <div className={styles.overlay} />
                <div className={`container ${styles.content}`}>
                    <h1 className={styles.title}>
                        {t('title')}
                    </h1>
                    <p className={styles.subtitle}>
                        {t('subtitle')}
                    </p>
                </div>
            </section>
        );
    }

    return <HeroBannerWithEvent event={event} />;
}

function HeroBannerWithEvent({ event }: { event: PublicEventDto }) {
    const t = useTranslations('catalog.hero');
    const { formatDate } = useFormatters();
    const imageUrl = event.imageUrl ?? event.thumbnailUrl;

    return (
        <section className={styles.hero} id="hero-banner">
            {imageUrl && (
                <Image
                    src={imageUrl}
                    alt={event.title}
                    fill
                    priority
                    sizes="100vw"
                    className={styles.image}
                />
            )}
            <div className={styles.overlay} />
            <div className={`container ${styles.content}`}>
                {/* M3: h1 is visually hidden, hero title is h2 */}
                <h1 className="sr-only">{t('title')} — WIZICO Events</h1>
                <div className={styles.badge}>{t('featured')}</div>
                <h2 className={styles.title}>{event.title}</h2>
                <div className={styles.meta}>
                    <span className={styles.metaItem}>
                        <IconCalendar size={16} />
                        {formatDate(event.startAt)}
                    </span>
                    {event.venueName && (
                        <span className={styles.metaItem}>
                            <IconMapPin size={16} />
                            {event.venueName}
                        </span>
                    )}
                </div>
                <Link
                    href={event.slug ? `/events/${event.slug}` : '#'}
                    className={styles.cta}
                    id="hero-cta"
                >
                    {t('viewDetails')}
                </Link>
            </div>
        </section>
    );
}
