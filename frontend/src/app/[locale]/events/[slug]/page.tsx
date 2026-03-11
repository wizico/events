import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import Image from 'next/image';
import dynamicImport from 'next/dynamic';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { fetchEventBySlug, ApiError } from '@/lib/api';
import { BASE_URL } from '@/lib/config';
import type { PublicEventDetailDto } from '@/lib/types';
import { formatDate, formatTime, formatPrice } from '@/lib/formatters';
import type { Locale } from '@/i18n/routing';
import { Badge } from '@/components/ui/Badge';
import { IconCalendar, IconMapPin, IconChevronLeft, IconImage } from '@/components/icons';
import { EventCountdown } from '@/components/events/EventCountdown';
import styles from './page.module.css';

const SeatmapSection = dynamicImport(
    () => import('@/components/seatmap/SeatmapSection'),
);

export const dynamic = 'force-dynamic';

// C5: Deduplicate fetch across generateMetadata and page component
// C3: Only treat 404 as "not found", let 500s propagate to error boundary
const getEvent = cache(async (slug: string, locale?: string): Promise<PublicEventDetailDto | null> => {
    try {
        return await fetchEventBySlug(slug, locale);
    } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
    }
});

export async function generateMetadata({
    params,
}: {
    params: Promise<{ slug: string; locale: string }>;
}): Promise<Metadata> {
    const { slug, locale } = await params;
    const event = await getEvent(slug, locale);
    const t = await getTranslations({ locale, namespace: 'event' });

    if (!event) {
        return { title: t('noTickets') };
    }

    const priceSuffix = event.minPrice !== null && event.minPrice !== undefined
        ? ` ${formatPrice(event.minPrice, undefined, locale)}`
        : '';
    const metaDescription = `${t('buyTicket')} ${event.title}. ${event.venueName ?? ''}, ${formatDate(event.startAt, locale)}.${priceSuffix}`;

    return {
        title: `${event.title} — ${t('tickets')}`,
        description: metaDescription,
        alternates: {
            canonical: `${BASE_URL}/events/${slug}`,
        },
        openGraph: {
            title: event.title,
            description: event.description?.slice(0, 160) ?? undefined,
            images: event.ogImageUrl
                ? [event.ogImageUrl]
                : event.imageUrl
                    ? [event.imageUrl]
                    : [],
            type: 'website',
        },
        twitter: {
            card: 'summary_large_image',
            title: event.title,
            description: event.description?.slice(0, 160) ?? undefined,
            images: event.ogImageUrl
                ? [event.ogImageUrl]
                : event.imageUrl
                    ? [event.imageUrl]
                    : [],
        },
    };
}

// M5: Build JSON-LD with conditional spread to avoid undefined values
function generateJsonLd(event: PublicEventDetailDto, slug: string) {
    return {
        '@context': 'https://schema.org',
        '@type': 'Event',
        name: event.title,
        ...(event.description && { description: event.description }),
        startDate: event.startAt,
        ...(event.endAt && { endDate: event.endAt }),
        ...(event.imageUrl && { image: event.imageUrl }),
        url: `${BASE_URL}/events/${slug}`,
        ...(event.venueName && {
            location: {
                '@type': 'Place',
                name: event.venueName,
                ...(event.address && { address: event.address }),
            },
        }),
        ...(event.organizer?.displayName && {
            organizer: {
                '@type': 'Organization',
                name: event.organizer.displayName,
            },
        }),
        ...(event.ticketTypes?.length > 0 && {
            offers: event.ticketTypes.map((tt) => ({
                '@type': 'Offer',
                name: tt.name,
                ...(tt.priceFiat !== null && tt.priceFiat !== undefined && { price: tt.priceFiat }),
                priceCurrency: tt.currency ?? 'KZT',
                availability:
                    tt.available !== null && tt.available !== undefined && tt.available <= 0
                        ? 'https://schema.org/SoldOut'
                        : 'https://schema.org/InStock',
                url: `${BASE_URL}/events/${slug}/purchase?type=${tt.id}`,
            })),
        }),
    };
}

// M7: Basic slug validation
function isValidSlug(slug: string): boolean {
    return slug.length > 0 && slug.length < 200 && /^[a-z0-9\-]+$/.test(slug);
}

export default async function EventPage({
    params,
}: {
    params: Promise<{ slug: string; locale: string }>;
}) {
    const { slug, locale } = await params;
    if (!isValidSlug(slug)) notFound();

    setRequestLocale(locale as Locale);

    const event = await getEvent(slug, locale);
    if (!event) notFound();

    const t = await getTranslations({ locale, namespace: 'event' });
    const tc = await getTranslations({ locale, namespace: 'catalog' });

    const jsonLd = generateJsonLd(event, slug);

    return (
        <div className={styles.page}>
            {/* JSON-LD Structured Data */}
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />

            {/* Back Link */}
            <div className="container">
                <Link href="/" className={styles.backLink} id="back-to-catalog">
                    <IconChevronLeft size={16} />
                    {tc('hero.viewDetails').replace(' →', '')}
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
                                <IconImage size={64} />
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
                                <IconCalendar size={18} />
                                <span>
                                    {formatDate(event.startAt, locale)}
                                    {event.endAt &&
                                        `, ${formatTime(event.startAt, locale)} — ${formatTime(event.endAt, locale)}`}
                                </span>
                            </div>

                            {event.venueName && (
                                <div className={styles.metaItem}>
                                    <IconMapPin size={18} />
                                    <span>
                                        {event.venueName}
                                        {event.address &&
                                            `, ${event.address}`}
                                    </span>
                                </div>
                            )}

                            {event.category && (
                                <div className={styles.metaItem}>
                                    <Badge variant="default">
                                        {event.category}
                                    </Badge>
                                </div>
                            )}
                        </div>

                        {/* Countdown */}
                        <EventCountdown targetDate={event.startAt} />

                        {/* Description */}
                        {event.description && (
                            <section className={styles.section}>
                                <h2 className={styles.sectionTitle}>
                                    {t('description')}
                                </h2>
                                <p className={styles.description}>
                                    {event.description}
                                </p>
                            </section>
                        )}

                        {/* Seatmap (if venue is linked) */}
                        {event.venueId && (
                            <SeatmapSection
                                venueId={event.venueId}
                                eventId={event.id}
                                slug={slug}
                                ticketTypes={event.ticketTypes}
                            />
                        )}

                        {/* Ticket Types (standard flow, shown when no venue) */}
                        {!event.venueId &&
                            event.ticketTypes &&
                            event.ticketTypes.length > 0 && (
                                <section className={styles.section}>
                                    <h2 className={styles.sectionTitle}>
                                        {t('tickets')}
                                    </h2>
                                    <div className={styles.ticketGrid}>
                                        {event.ticketTypes.map((tt) => {
                                            const isSoldOut =
                                                tt.available !== null && tt.available !== undefined &&
                                                tt.available <= 0;
                                            const progress =
                                                tt.maxSupply !== null && tt.maxSupply !== undefined &&
                                                    tt.maxSupply > 0
                                                    ? (tt.mintedCount /
                                                        tt.maxSupply) *
                                                    100
                                                    : 0;

                                            return (
                                                <div
                                                    key={tt.id}
                                                    className={`${styles.ticketCard} ${isSoldOut ? styles.soldOut : ''}`}
                                                    id={`ticket-type-${tt.id}`}
                                                >
                                                    <div
                                                        className={
                                                            styles.ticketHeader
                                                        }
                                                    >
                                                        <h3
                                                            className={
                                                                styles.ticketName
                                                            }
                                                        >
                                                            {tt.name}
                                                        </h3>
                                                        {isSoldOut && (
                                                            <Badge variant="error">
                                                                {tc('card.soldOut')}
                                                            </Badge>
                                                        )}
                                                        {tt.transferable &&
                                                            !isSoldOut && (
                                                                <Badge variant="info">
                                                                    Transferable
                                                                </Badge>
                                                            )}
                                                    </div>

                                                    {tt.description && (
                                                        <p
                                                            className={
                                                                styles.ticketDesc
                                                            }
                                                        >
                                                            {tt.description}
                                                        </p>
                                                    )}

                                                    <div
                                                        className={
                                                            styles.ticketPrices
                                                        }
                                                    >
                                                        {tt.priceFiat !==
                                                            null && tt.priceFiat !==
                                                            undefined && (
                                                                <span
                                                                    className={
                                                                        styles.priceFiat
                                                                    }
                                                                >
                                                                    {formatPrice(
                                                                        tt.priceFiat,
                                                                        tt.currency,
                                                                        locale,
                                                                    )}
                                                                </span>
                                                            )}
                                                        {tt.priceSol !==
                                                            null && tt.priceSol !==
                                                            undefined && (
                                                                <span
                                                                    className={
                                                                        styles.priceSol
                                                                    }
                                                                >
                                                                    {tt.priceSol}{' '}
                                                                    SOL
                                                                </span>
                                                            )}
                                                    </div>

                                                    {tt.maxSupply !== null && tt.maxSupply !== undefined && (
                                                        <div
                                                            className={
                                                                styles.supply
                                                            }
                                                        >
                                                            <div
                                                                className={
                                                                    styles.progressTrack
                                                                }
                                                            >
                                                                <div
                                                                    className={
                                                                        styles.progressFill
                                                                    }
                                                                    style={{
                                                                        width: `${progress}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                            <span
                                                                className={
                                                                    styles.supplyText
                                                                }
                                                            >
                                                                {tt.available ??
                                                                    0}{' '}
                                                                /{' '}
                                                                {tt.maxSupply}
                                                            </span>
                                                        </div>
                                                    )}

                                                    {!isSoldOut && (
                                                        <Link
                                                            href={`/events/${slug}/purchase?type=${tt.id}`}
                                                            className={
                                                                styles.buyLink
                                                            }
                                                            id={`buy-ticket-${tt.id}`}
                                                        >
                                                            {tc('card.buy')}
                                                        </Link>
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
                                <h2 className={styles.sectionTitle}>
                                    {t('organizer')}
                                </h2>
                                <div className={styles.organizer}>
                                    <div className={styles.organizerAvatar}>
                                        <span>
                                            {event.organizer.displayName[0]}
                                        </span>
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

            {/* Mobile Sticky CTA */}
            {event.ticketTypes && event.ticketTypes.length > 0 && (() => {
                const availableType = event.ticketTypes.find(tt => (tt.available ?? 1) > 0) ?? event.ticketTypes[0];
                return (
                    <div className={styles.stickyCta}>
                        <div className={styles.stickyCtaInner}>
                            <div className={styles.stickyCtaPrice}>
                                {event.minPrice !== null && event.minPrice !== undefined
                                    ? `${tc('card.from')} ${formatPrice(event.minPrice, undefined, locale)}`
                                    : t('tickets')}
                            </div>
                            <Link
                                href={`/events/${slug}/purchase?type=${availableType.id}`}
                                className={styles.stickyCtaButton}
                                id="mobile-sticky-cta"
                            >
                                {t('buyTicket')}
                            </Link>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
}
