import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { fetchEventBySlug, ApiError } from '@/lib/api';
import type { PublicEventDetailDto } from '@/lib/types';
import { IconChevronLeft } from '@/components/icons';
import { CheckoutForm } from '@/components/checkout/CheckoutForm';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

const getEvent = cache(async (slug: string): Promise<PublicEventDetailDto | null> => {
    try {
        return await fetchEventBySlug(slug);
    } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
    }
});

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
        title: `Купить билеты — ${event.title}`,
        description: `Покупка билетов на ${event.title}`,
        robots: { index: false, follow: false },
    };
}

export default async function PurchasePage({
    params,
    searchParams,
}: {
    params: Promise<{ slug: string }>;
    searchParams: Promise<{ type?: string; seat?: string; seats?: string; quantity?: string }>;
}) {
    const { slug } = await params;
    const { type: preselectedType, seat: seatId, seats: seatsParam } = await searchParams;

    // Parse pre-selected seats from seatmap (format: seatId:ticketTypeId)
    const seatTicketPairs: Array<{ seatId: string; ticketTypeId: string }> = [];
    if (seatsParam) {
        for (const entry of seatsParam.split(',').filter(Boolean)) {
            const [sid, ttid] = entry.split(':');
            if (sid) seatTicketPairs.push({ seatId: sid, ticketTypeId: ttid || '' });
        }
    } else if (seatId) {
        seatTicketPairs.push({ seatId, ticketTypeId: preselectedType || '' });
    }

    const event = await getEvent(slug);
    if (!event) notFound();

    // Filter available ticket types only
    const availableTypes = event.ticketTypes?.filter(
        (tt) => tt.available == null || tt.available > 0,
    ) ?? [];

    if (availableTypes.length === 0) {
        return (
            <div className={styles.page}>
                <div className="container">
                    <Link href={`/events/${slug}`} className={styles.backLink}>
                        <IconChevronLeft size={16} />
                        {event.title}
                    </Link>
                    <div className={styles.emptyState}>
                        <h1>Все билеты проданы</h1>
                        <p>К сожалению, билетов на это мероприятие больше нет.</p>
                        <Link href="/" className={styles.backToEvents}>
                            ← К афише
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.page}>
            <div className="container">
                <Link href={`/events/${slug}`} className={styles.backLink} id="back-to-event">
                    <IconChevronLeft size={16} />
                    {event.title}
                </Link>

                <h1 className={styles.heading}>Оформление заказа</h1>

                <CheckoutForm
                    event={event}
                    ticketTypes={availableTypes}
                    preselectedTypeId={preselectedType}
                    seatTicketPairs={seatTicketPairs}
                />
            </div>
        </div>
    );
}
