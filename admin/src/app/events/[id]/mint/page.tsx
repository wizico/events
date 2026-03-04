'use client';

import React, { Suspense, use } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { fetcher } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { MintForm } from '@/components/features/MintForm';
import { SkeletonForm } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import type { TicketTypesResponse } from '@/types';
import styles from './page.module.css';

function MintPageContent({ id }: { id: string }) {
    const searchParams = useSearchParams();
    const defaultTypeId = searchParams.get('typeId') ?? undefined;

    const { data: ticketTypesData, error, mutate } = useSWR<TicketTypesResponse>(
        `/events/${id}/ticket-types`,
        fetcher,
    );

    const ticketTypes = Array.isArray(ticketTypesData) ? ticketTypesData : [];
    const isLoading = !ticketTypesData && !error;

    return (
        <>
            {error && (
                <ErrorState
                    message={`Ошибка загрузки типов билетов: ${error instanceof Error ? error.message : 'неизвестная ошибка'}`}
                    onRetry={() => mutate()}
                />
            )}

            {isLoading && <SkeletonForm />}

            {!isLoading && !error && ticketTypes.length === 0 && (
                <EmptyState
                    icon="🎫"
                    title="Нет типов билетов"
                    description="Сначала создайте тип билета на странице мероприятия"
                    action={
                        <Link href={`/events/${id}`}>
                            <Button variant="ghost" size="sm">← К мероприятию</Button>
                        </Link>
                    }
                />
            )}

            {!isLoading && !error && ticketTypes.length > 0 && (
                <MintForm
                    eventId={id}
                    ticketTypes={ticketTypes}
                    defaultTypeId={defaultTypeId}
                    onSuccess={() => mutate()}
                />
            )}
        </>
    );
}

export default function MintPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);

    return (
        <div className={styles.page}>
            <Link href={`/events/${id}`} className={styles.backLink}>
                ← Назад к мероприятию
            </Link>

            <div className={styles.header}>
                <h1 className={styles.title}>Минт билета</h1>
                <p className={styles.subtitle}>
                    Создайте билет и отправьте его на кошелёк или email получателя
                </p>
            </div>

            <Suspense fallback={<SkeletonForm />}>
                <MintPageContent id={id} />
            </Suspense>
        </div>
    );
}
