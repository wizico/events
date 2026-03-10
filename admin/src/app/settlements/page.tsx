'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { fetcher } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import type { SettlementsResponse, SettlementStatus } from '@/types';
import styles from './page.module.css';

function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

function formatAmount(amount: number, currency: string) {
    return `${amount.toLocaleString('ru-RU')} ${currency}`;
}

const STATUS_OPTIONS: { value: string; label: string }[] = [
    { value: '', label: 'Все статусы' },
    { value: 'pending', label: 'Ожидает' },
    { value: 'approved', label: 'Одобрен' },
    { value: 'paid', label: 'Оплачен' },
    { value: 'failed', label: 'Ошибка' },
];

export default function SettlementsPage() {
    const router = useRouter();
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState('');

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '20');
    if (status) params.set('status', status);

    const { data, error, isLoading, mutate } = useSWR<SettlementsResponse>(
        `/admin/settlements?${params.toString()}`,
        fetcher,
    );

    const totalPages = data ? Math.ceil(data.total / data.limit) : 0;

    return (
        <div className={styles.page}>
            <h1>Выплаты организаторам</h1>

            {/* Filters */}
            <div className={styles.filters}>
                <select
                    id="filter-status"
                    className={styles.filterSelect}
                    value={status}
                    onChange={(e) => { setStatus(e.target.value); setPage(1); }}
                >
                    {STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                </select>
            </div>

            {isLoading && <SkeletonDetail />}

            {error && (
                <ErrorState
                    message="Ошибка загрузки выплат"
                    onRetry={() => mutate()}
                />
            )}

            {data?.data.length === 0 && (
                <EmptyState
                    icon=""
                    title="Нет выплат"
                    description={
                        status
                            ? 'Попробуйте изменить фильтр'
                            : 'Выплаты появятся после завершения мероприятий'
                    }
                />
            )}

            {data && data.data.length > 0 && (
                <>
                    <div className={styles.tableWrap}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th>Организатор</th>
                                    <th>Мероприятие</th>
                                    <th>Gross</th>
                                    <th>Fee</th>
                                    <th>Net</th>
                                    <th>Статус</th>
                                    <th>Дата</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.data.map((s) => (
                                    <tr
                                        key={s.id}
                                        onClick={() => router.push(`/settlements/${s.id}`)}
                                    >
                                        <td>{s.organizerName}</td>
                                        <td>{s.eventTitle ?? '—'}</td>
                                        <td>
                                            <span className={styles.amount}>
                                                {formatAmount(s.grossAmount, s.currency)}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={styles.fee}>
                                                {formatAmount(s.platformFee, s.currency)}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={styles.amount}>
                                                {formatAmount(s.netAmount, s.currency)}
                                            </span>
                                        </td>
                                        <td>
                                            <Badge variant={s.status} />
                                        </td>
                                        <td>{formatDate(s.createdAt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    <div className={styles.pagination}>
                        <span>
                            Показано {(data.page - 1) * data.limit + 1}–
                            {Math.min(data.page * data.limit, data.total)} из {data.total}
                        </span>
                        <div className={styles.paginationButtons}>
                            <button
                                className={styles.paginationBtn}
                                disabled={page <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                            >
                                ← Назад
                            </button>
                            <button
                                className={styles.paginationBtn}
                                disabled={page >= totalPages}
                                onClick={() => setPage((p) => p + 1)}
                            >
                                Далее →
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
