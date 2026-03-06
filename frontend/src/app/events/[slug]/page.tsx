import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { fetchEventBySlug } from '@/lib/api';
import type { PublicEventDetailDto } from '@/lib/types';
import { formatDate, formatTime, formatPrice } from '@/lib/formatters';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

async function getEvent(slug: string): Promise<PublicEventDetailDto | null> {
    try {
        return await fetchEventBySlug(slug);
    } catch {
        return null;
    }
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ slug: string }>;
}): Promise<Metadata> {
    const { slug } = await params;
    const event = await getEvent(slug);
    if (!event) {
        return { title: 'Мероприятие не найдено' };
    }

    return {
        title: `${event.title} — Билеты`,
        description: `Купить билеты на ${event.title}. ${event.venueName ?? ''}, ${formatDate(event.startAt)}.${event.minPrice != null ? ` От ${formatPrice(event.minPrice)}` : ''}`,
        openGraph: {
            title: event.title,
            description: event.description?.slice(0, 160) ?? undefined,
            images: event.imageUrl ? [event.imageUrl] : [],
            type: 'website',
        },
    };
}

export default async function EventPage({
    params,
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const event = await getEvent(slug);
    if (!event) notFound();

    return (
        <div className={styles.page}>
            {/* Back Link */}
            <div className="container">
                <Link href="/" className={styles.backLink}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="15 18 9 12 15 6" />
                    </svg>
                    Назад к афише
                </Link>
            </div>

            {/* Hero Image */}
            <div className={styles.heroWrap}>
                <div className="container">
                    <div className={styles.heroImage}>
                        {event.imageUrl ? (
                            <Image
                                src={event.imageUrl}
                                alt={event.title}
                                fill
                                priority
                                sizes="(max-width: 1280px) 100vw, 1280px"
                                className={styles.image}
                            />
                        ) : (
                            <div className={styles.imagePlaceholder}>
                                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                                    <circle cx="8.5" cy="8.5" r="1.5" />
                                    <polyline points="21 15 16 10 5 21" />
                                </svg>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Event Info */}
            <div className="container">
                <div className={styles.content}>
                    <div className={styles.main}>
                        <h1 className={styles.title}>{event.title}</h1>

                        <div className={styles.metaGrid}>
                            <div className={styles.metaItem}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                    <line x1="16" y1="2" x2="16" y2="6" />
                                    <line x1="8" y1="2" x2="8" y2="6" />
                                    <line x1="3" y1="10" x2="21" y2="10" />
                                </svg>
                                <span>
                                    {formatDate(event.startAt)}
                                    {event.endAt && `, ${formatTime(event.startAt)} — ${formatTime(event.endAt)}`}
                                </span>
                            </div>

                            {event.venueName && (
                                <div className={styles.metaItem}>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                                        <circle cx="12" cy="10" r="3" />
                                    </svg>
                                    <span>
                                        {event.venueName}
                                        {event.address && `, ${event.address}`}
                                    </span>
                                </div>
                            )}

                            {event.category && (
                                <div className={styles.metaItem}>
                                    <Badge variant="default">{event.category}</Badge>
                                </div>
                            )}
                        </div>

                        {/* Description */}
                        {event.description && (
                            <section className={styles.section}>
                                <h2 className={styles.sectionTitle}>Описание</h2>
                                <p className={styles.description}>{event.description}</p>
                            </section>
                        )}

                        {/* Ticket Types */}
                        {event.ticketTypes && event.ticketTypes.length > 0 && (
                            <section className={styles.section}>
                                <h2 className={styles.sectionTitle}>Билеты</h2>
                                <div className={styles.ticketGrid}>
                                    {event.ticketTypes.map((tt) => {
                                        const isSoldOut = tt.available != null && tt.available <= 0;
                                        const progress =
                                            tt.maxSupply != null && tt.maxSupply > 0
                                                ? (tt.mintedCount / tt.maxSupply) * 100
                                                : 0;

                                        return (
                                            <div
                                                key={tt.id}
                                                className={`${styles.ticketCard} ${isSoldOut ? styles.soldOut : ''}`}
                                            >
                                                <div className={styles.ticketHeader}>
                                                    <h3 className={styles.ticketName}>{tt.name}</h3>
                                                    {isSoldOut && <Badge variant="error">Sold out</Badge>}
                                                    {tt.transferable && !isSoldOut && (
                                                        <Badge variant="info">Transferable</Badge>
                                                    )}
                                                </div>

                                                {tt.description && (
                                                    <p className={styles.ticketDesc}>{tt.description}</p>
                                                )}

                                                <div className={styles.ticketPrices}>
                                                    {tt.priceFiat != null && (
                                                        <span className={styles.priceFiat}>
                                                            {formatPrice(tt.priceFiat, tt.currency)}
                                                        </span>
                                                    )}
                                                    {tt.priceSol != null && (
                                                        <span className={styles.priceSol}>
                                                            {tt.priceSol} SOL
                                                        </span>
                                                    )}
                                                </div>

                                                {tt.maxSupply != null && (
                                                    <div className={styles.supply}>
                                                        <div className={styles.progressTrack}>
                                                            <div
                                                                className={styles.progressFill}
                                                                style={{ width: `${progress}%` }}
                                                            />
                                                        </div>
                                                        <span className={styles.supplyText}>
                                                            {tt.available ?? 0} / {tt.maxSupply}
                                                        </span>
                                                    </div>
                                                )}

                                                {!isSoldOut && (
                                                    <Button variant="primary" size="sm" fullWidth>
                                                        Купить →
                                                    </Button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        )}

                        {/* Organizer */}
                        {event.organizer?.displayName && (
                            <section className={styles.section}>
                                <h2 className={styles.sectionTitle}>Организатор</h2>
                                <div className={styles.organizer}>
                                    <div className={styles.organizerAvatar}>
                                        <span>{event.organizer.displayName[0]}</span>
                                    </div>
                                    <span className={styles.organizerName}>
                                        {event.organizer.displayName}
                                    </span>
                                </div>
                            </section>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
