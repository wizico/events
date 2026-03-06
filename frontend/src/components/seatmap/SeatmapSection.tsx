'use client';

import React, { useState, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { fetchVenueLayout } from '@/lib/api';
import type { VenueLayoutDto, PublicTicketTypeDto } from '@/lib/types';
import type { SelectedSeatInfo } from './SeatmapViewer';
import styles from './SeatmapSection.module.css';

const SeatmapViewer = dynamic(
    () => import('@/components/seatmap/SeatmapViewer'),
    { ssr: false },
);

interface SeatmapSectionProps {
    venueId: string;
    eventId: string;
    slug: string;
    ticketTypes?: PublicTicketTypeDto[];
}

export default function SeatmapSection({
    venueId,
    eventId,
    slug,
    ticketTypes = [],
}: SeatmapSectionProps) {
    const [layout, setLayout] = useState<VenueLayoutDto | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedSeats, setSelectedSeats] = useState<SelectedSeatInfo[]>([]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        fetchVenueLayout(venueId)
            .then((data) => {
                if (!cancelled) setLayout(data);
            })
            .catch((err) => {
                if (!cancelled)
                    setError(
                        err instanceof Error ? err.message : 'Не удалось загрузить схему зала',
                    );
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [venueId]);

    const handleSeatsChange = useCallback((seats: SelectedSeatInfo[]) => {
        setSelectedSeats(seats);
    }, []);

    if (loading) {
        return (
            <section className={styles.section}>
                <h2 className={styles.title}>Выбор мест</h2>
                <div className={styles.loading}>
                    <div className={styles.spinner} />
                    Загрузка схемы зала…
                </div>
            </section>
        );
    }

    if (error || !layout) {
        return (
            <section className={styles.section}>
                <h2 className={styles.title}>Выбор мест</h2>
                <div className={styles.error}>{error ?? 'Нет данных о зале'}</div>
            </section>
        );
    }

    // Calculate price per seat (use first ticket type as default)
    const seatPrice = ticketTypes.length > 0 ? (ticketTypes[0].priceFiat ?? 0) : 0;
    const totalPrice = seatPrice * selectedSeats.length;

    const purchaseUrl = selectedSeats.length > 0
        ? `/events/${slug}/purchase?seats=${selectedSeats.map(s => s.seatId).join(',')}&quantity=${selectedSeats.length}`
        : null;

    return (
        <section className={styles.section}>
            <h2 className={styles.title}>Выбор мест</h2>
            <SeatmapViewer
                venueId={venueId}
                eventId={eventId}
                layout={layout}
                ticketTypes={ticketTypes}
                onSeatsChange={handleSeatsChange}
            />
            {selectedSeats.length > 0 && (
                <div className={styles.cartBar}>
                    <div className={styles.cartInfo}>
                        <span className={styles.cartCount}>
                            🎫 {selectedSeats.length} {selectedSeats.length === 1 ? 'билет' : selectedSeats.length < 5 ? 'билета' : 'билетов'}
                            {seatPrice > 0 && (
                                <span className={styles.cartPricePerSeat}>
                                    {' '}× {seatPrice.toLocaleString()} ₸
                                </span>
                            )}
                        </span>
                        <span className={styles.cartSeats}>
                            {selectedSeats.map(s =>
                                `${s.sectionName} р.${s.rowLabel} м.${s.seatLabel}`
                            ).join(' · ')}
                        </span>
                    </div>
                    <div className={styles.cartRight}>
                        {totalPrice > 0 && (
                            <span className={styles.cartTotal}>
                                {totalPrice.toLocaleString()} ₸
                            </span>
                        )}
                        <a href={purchaseUrl!} className={styles.purchaseBtn}>
                            Купить →
                        </a>
                    </div>
                </div>
            )}
        </section>
    );
}
