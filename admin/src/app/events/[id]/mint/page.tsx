'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { fetcher } from '@/lib/api';
import { MintForm } from '@/components/features/MintForm';
import type { TicketTypesResponse } from '@/types';
import styles from '../page.module.css';

export default function MintPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const searchParams = useSearchParams();
    const defaultTypeId = searchParams.get('typeId') ?? undefined;

    const { data: ticketTypesData, mutate } = useSWR<TicketTypesResponse>(
        `/events/${id}/ticket-types`,
        fetcher,
    );

    const ticketTypes = ticketTypesData?.data || [];

    return (
        <div className={styles.page}>
            <Link href={`/events/${id}`} className={styles.backLink}>
                ← Назад к мероприятию
            </Link>

            {ticketTypes.length > 0 ? (
                <MintForm
                    eventId={id}
                    ticketTypes={ticketTypes}
                    defaultTypeId={defaultTypeId}
                    onSuccess={() => mutate()}
                />
            ) : (
                <div className={styles.loading}>
                    Загрузка типов билетов...
                </div>
            )}
        </div>
    );
}
