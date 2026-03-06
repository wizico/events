'use client';

import React, { useState, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { fetchVenueLayout } from '@/lib/api';
import type { VenueLayoutDto } from '@/lib/types';
import styles from './SeatmapSection.module.css';

const SeatmapViewer = dynamic(
    () => import('@/components/seatmap/SeatmapViewer'),
    { ssr: false },
);

interface SeatmapSectionProps {
    venueId: string;
    eventId: string;
    slug: string;
}

interface SelectedSeat {
    seatId: string;
    sectionName: string;
    rowLabel: string;
    seatLabel: string;
}

export default function SeatmapSection({
    venueId,
    eventId,
    slug,
}: SeatmapSectionProps) {
    const [layout, setLayout] = useState<VenueLayoutDto | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedSeat, setSelectedSeat] = useState<SelectedSeat | null>(null);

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

    const handleSeatSelect = useCallback(
        (
            seat: {
                seatId: string;
                sectionName: string;
                rowLabel: string;
                seatLabel: string;
            } | null,
        ) => {
            setSelectedSeat(seat);
        },
        [],
    );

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

    return (
        <section className={styles.section}>
            <h2 className={styles.title}>Выбор мест</h2>
            <SeatmapViewer
                venueId={venueId}
                eventId={eventId}
                layout={layout}
                onSeatSelect={handleSeatSelect}
            />
            {selectedSeat && (
                <div className={styles.selectedInfo}>
                    <p>
                        Выбрано: <strong>{selectedSeat.sectionName}</strong> — Ряд{' '}
                        {selectedSeat.rowLabel}, Место {selectedSeat.seatLabel}
                    </p>
                    <a
                        href={`/events/${slug}/purchase?seat=${selectedSeat.seatId}`}
                        className={styles.purchaseLink}
                    >
                        Купить →
                    </a>
                </div>
            )}
        </section>
    );
}
