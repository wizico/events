'use client';

import React from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { fetcher } from '@/lib/api';
import { EventCard } from '@/components/features/EventCard';
import { Button } from '@/components/ui/Button';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import type { EventsResponse, Event as AppEvent } from '@/types';
import styles from './page.module.css';

export default function EventsPage() {
  const { data, error, isLoading, mutate } = useSWR<EventsResponse>('/events', fetcher);

  // After ApiClient unwraps outer { data }, we get { data: Event[], meta }
  // (backend events endpoint uses 'data' key, not 'events')
  const raw = data as EventsResponse & { data?: AppEvent[] };
  const events: AppEvent[] = raw?.events
    ?? raw?.data
    ?? (Array.isArray(data) ? data : []);

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Мои мероприятия</h1>
        <Link href="/events/new">
          <Button variant="primary">+ Создать</Button>
        </Link>
      </div>

      {error && (
        <ErrorState
          message={`Ошибка загрузки: ${error instanceof Error ? error.message : 'неизвестная ошибка'}`}
          onRetry={() => mutate()}
        />
      )}

      {isLoading && (
        <div className={styles.eventsGrid}>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {!isLoading && !error && events.length === 0 && (
        <EmptyState
          icon="🎫"
          title="Нет мероприятий"
          description="Создайте первое мероприятие, чтобы начать продавать билеты"
          action={
            <Link href="/events/new">
              <Button variant="primary">+ Создать мероприятие</Button>
            </Link>
          }
        />
      )}

      {!isLoading && !error && events.length > 0 && (
        <div className={styles.eventsGrid}>
          {events.map((event) => (
            <EventCard key={event.id} {...event} />
          ))}
        </div>
      )}
    </div>
  );
}
