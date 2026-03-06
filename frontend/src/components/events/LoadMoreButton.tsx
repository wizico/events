'use client';

import { useState, useCallback } from 'react';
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
    const [extraEvents, setExtraEvents] = useState<PublicEventDto[]>([]);
    const [loading, setLoading] = useState(false);
    // M8: Error state for user feedback
    const [error, setError] = useState(false);
    const [page, setPage] = useState(2); // page 1 already loaded by server

    const totalLoaded = initialLoaded + extraEvents.length;
    const hasMore = totalLoaded < initialTotal;

    // M2: Use shared fetchEventsClient instead of duplicating API logic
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
            // M8: Show error state with retry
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
                            'Не удалось загрузить. Попробовать снова?'
                        ) : (
                            'Показать ещё →'
                        )}
                    </button>
                </div>
            )}
        </>
    );
}
