'use client';

import { Link } from '@/i18n/navigation';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { PublicEventDto } from '@/lib/types';
import { useFormatters } from '@/i18n/useFormatters';
import { Badge } from '@/components/ui/Badge';
import { IconClock, IconMapPin } from '@/components/icons';
import styles from './EventCard.module.css';

interface EventCardProps {
    event: PublicEventDto;
}

export function EventCard({ event }: EventCardProps) {
    const t = useTranslations('catalog.card');
    const { formatPrice, formatDateShort, formatTime } = useFormatters();
    const isSoldOut = event.totalTickets > 0 && event.soldTickets >= event.totalTickets;
    const imageUrl = event.thumbnailUrl ?? event.imageUrl;

    return (
        <Link
            href={event.slug ? `/events/${event.slug}` : '#'}
            className={styles.card}
        >
            <div className={styles.imageWrap}>
                {imageUrl ? (
                    <Image
                        src={imageUrl}
                        alt={event.title}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className={styles.image}
                    />
                ) : (
                    <div className={styles.imagePlaceholder}>
                        <svg
                            width="48"
                            height="48"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            aria-hidden="true"
                        >
                            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                            <circle cx="8.5" cy="8.5" r="1.5" />
                            <polyline points="21 15 16 10 5 21" />
                        </svg>
                    </div>
                )}
                {isSoldOut && (
                    <div className={styles.soldOutOverlay}>
                        <Badge variant="error">{t('soldOut')}</Badge>
                    </div>
                )}
            </div>

            <div className={styles.content}>
                <div className={styles.meta}>
                    <span className={styles.date}>{formatDateShort(event.startAt)}</span>
                    {event.category && <Badge variant="default">{event.category}</Badge>}
                </div>

                <h3 className={styles.title}>{event.title}</h3>

                <div className={styles.details}>
                    <span className={styles.detail}>
                        <IconClock />
                        {formatTime(event.startAt)}
                    </span>
                    {event.venueName && (
                        <span className={styles.detail}>
                            <IconMapPin />
                            {event.venueName}
                        </span>
                    )}
                </div>

                <div className={styles.footer}>
                    <span className={styles.price}>
                        {event.minPrice != null
                            ? `${t('from')} ${formatPrice(event.minPrice)}`
                            : '—'}
                    </span>
                    {!isSoldOut && (
                        <span className={styles.cta}>{t('buy')}</span>
                    )}
                </div>
            </div>
        </Link>
    );
}
