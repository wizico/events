'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import type { PublicEventDto } from '@/lib/types';
import { fetchEventsClient } from '@/lib/api';
import { EventCard } from './EventCard';
import { Spinner } from '@/components/ui/Spinner';
import styles from './LoadMoreButton.module.css';

interface LoadMoreButtonProps {
    initialTotal: number;
    initialLoaded: number;
    category?: string;
    limit?: number;
}

export function LoadMoreButton({
    initialTotal,
    initialLoaded,
    category,
    limit = 12,
}: LoadMoreButtonProps) {
    const t = useTranslations('catalog');
    const te = useTranslations('common.errors');
    const [extraEvents, setExtraEvents] = useState<PublicEventDto[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);
    const [page, setPage] = useState(2);

    const totalLoaded = initialLoaded + extraEvents.length;
    const hasMore = totalLoaded < initialTotal;

    const handleLoadMore = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            const result = await fetchEventsClient({
                status: 'active',
                category: category || undefined,
                page,
                limit,
            });
            setExtraEvents((prev) => [...prev, ...result.data]);
            setPage((p) => p + 1);
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }, [page, limit, category]);

    return (
        <>
            {extraEvents.length > 0 && (
                <div className="grid-catalog">
                    {extraEvents.map((event) => (
                        <EventCard key={event.id} event={event} />
                    ))}
                </div>
            )}
            {hasMore && (
                <div className={styles.wrapper}>
                    <button
                        className={`${styles.button} ${error ? styles.error : ''}`}
                        onClick={handleLoadMore}
                        disabled={loading}
                        id="load-more-button"
                    >
                        {loading ? (
                            <Spinner size="sm" />
                        ) : error ? (
                            te('loadFailed')
                        ) : (
                            t('loadMore')
                        )}
                    </button>
                </div>
            )}
        </>
    );
}
