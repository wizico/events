'use client';

import React from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { fetcher } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import type { Venue } from '@/types';
import styles from './page.module.css';

export default function VenuesPage() {
    const { data: venues, error, mutate } = useSWR<Venue[]>('/admin/venues', fetcher);

    if (!venues && !error) {
        return <div className={styles.page}><SkeletonDetail /></div>;
    }

    if (error) {
        return (
            <div className={styles.page}>
                <ErrorState message="Ошибка загрузки залов" onRetry={() => mutate()} />
            </div>
        );
    }

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <h1 className={styles.title}>🏛 Залы</h1>
                <Link href="/venues/new">
                    <Button variant="primary">+ Новый зал</Button>
                </Link>
            </div>

            {venues && venues.length === 0 ? (
                <EmptyState
                    icon="🏛"
                    title="Нет залов"
                    description="Создайте первый зал, чтобы привязывать его к мероприятиям"
                    action={
                        <Link href="/venues/new">
                            <Button variant="primary" size="sm">
                                + Создать зал
                            </Button>
                        </Link>
                    }
                />
            ) : (
                <div className={styles.grid}>
                    {venues?.map((venue) => (
                        <Link
                            key={venue.id}
                            href={`/venues/${venue.id}/edit`}
                            className={styles.cardLink}
                        >
                            <Card noPadding>
                                <div className={styles.venueCard}>
                                    <div className={styles.venueIcon}>🏛</div>
                                    <div className={styles.venueInfo}>
                                        <h3 className={styles.venueName}>{venue.name}</h3>
                                        <div className={styles.venueMeta}>
                                            <span>🪑 {venue.totalSeats} мест</span>
                                            <span>📐 {venue.width} × {venue.height}</span>
                                        </div>
                                    </div>
                                    <div className={styles.venueDate}>
                                        {new Date(venue.createdAt).toLocaleDateString('ru-RU')}
                                    </div>
                                </div>
                            </Card>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}
