'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { fetcher } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import type { AdminOrdersResponse, AdminOrderSummary, OrderStatus, PaymentStatus } from '@/types';
import styles from './page.module.css';

function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function formatAmount(amount: number | null, currency: string) {
    if (amount === null) return '—';
    return `${amount.toLocaleString('ru-RU')} ${currency}`;
}

const STATUS_OPTIONS: { value: string; label: string }[] = [
    { value: '', label: 'Все статусы' },
    { value: 'pending', label: 'Ожидает' },
    { value: 'completed', label: 'Завершён' },
    { value: 'cancelled', label: 'Отменён' },
    { value: 'expired', label: 'Истёк' },
];

const PAYMENT_STATUS_OPTIONS: { value: string; label: string }[] = [
    { value: '', label: 'Все оплаты' },
    { value: 'pending', label: 'Ожидает' },
    { value: 'paid', label: 'Оплачен' },
    { value: 'refunded', label: 'Возврат' },
    { value: 'failed', label: 'Ошибка' },
];

const METHOD_OPTIONS: { value: string; label: string }[] = [
    { value: '', label: 'Все методы' },
    { value: 'kaspi', label: 'Kaspi QR' },
    { value: 'stripe', label: 'Stripe' },
    { value: 'cloudpayments', label: 'CloudPayments' },
    { value: 'sol', label: 'SOL' },
];

export default function OrdersPage() {
    const router = useRouter();
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState('');
    const [paymentStatus, setPaymentStatus] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('');
    const [searchInput, setSearchInput] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

    // Debounce search (R1)
    const handleSearchChange = useCallback((value: string) => {
        setSearchInput(value);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            setDebouncedSearch(value);
            setPage(1);
        }, 300);
    }, []);

    useEffect(() => {
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, []);

    // Build SWR key with all params (R2)
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '20');
    if (status) params.set('status', status);
    if (paymentStatus) params.set('paymentStatus', paymentStatus);
    if (paymentMethod) params.set('paymentMethod', paymentMethod);
    if (debouncedSearch) params.set('search', debouncedSearch);

    const { data, error, isLoading, mutate: mutateList } = useSWR<AdminOrdersResponse>(
        `/order/admin?${params.toString()}`,
        fetcher,
    );

    const { data: summary, error: summaryError } = useSWR<AdminOrderSummary>(
        '/order/admin/summary',
        fetcher,
    );

    const totalPages = data ? Math.ceil(data.total / data.limit) : 0;

    return (
        <div className={styles.page}>
            <h1>Заказы</h1>

            {/* Summary Cards */}
            {summary && !summaryError && (
                <div className={styles.summaryGrid}>
                    <Card noPadding>
                        <div className={styles.statCard}>
                            <span className={styles.statValue}>{summary.total}</span>
                            <span className={styles.statLabel}>Всего</span>
                        </div>
                    </Card>
                    <Card noPadding>
                        <div className={styles.statCard}>
                            <span className={styles.statValue}>{summary.completed}</span>
                            <span className={styles.statLabel}>Завершены</span>
                        </div>
                    </Card>
                    <Card noPadding>
                        <div className={styles.statCard}>
                            <span className={styles.statValue}>{summary.pending}</span>
                            <span className={styles.statLabel}>Ожидают</span>
                        </div>
                    </Card>
                    <Card noPadding>
                        <div className={styles.statCard}>
                            <span className={styles.statValue}>{summary.cancelled}</span>
                            <span className={styles.statLabel}>Отменены</span>
                        </div>
                    </Card>
                    <Card noPadding>
                        <div className={styles.statCard}>
                            <span className={styles.statValue}>
                                {summary.totalRevenue.toLocaleString('ru-RU')}
                            </span>
                            <span className={styles.statLabel}>Выручка ₸</span>
                        </div>
                    </Card>
                </div>
            )}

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

                <select
                    id="filter-payment-status"
                    className={styles.filterSelect}
                    value={paymentStatus}
                    onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }}
                >
                    {PAYMENT_STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                </select>

                <select
                    id="filter-method"
                    className={styles.filterSelect}
                    value={paymentMethod}
                    onChange={(e) => { setPaymentMethod(e.target.value); setPage(1); }}
                >
                    {METHOD_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                </select>

                <input
                    id="search-orders"
                    className={styles.searchInput}
                    type="text"
                    placeholder="Поиск по email или ID заказа..."
                    value={searchInput}
                    onChange={(e) => handleSearchChange(e.target.value)}
                />
            </div>

            {/* Loading */}
            {isLoading && <SkeletonDetail />}

            {/* Error */}
            {error && (
                <ErrorState
                    message="Ошибка загрузки заказов"
                    onRetry={() => mutateList()}
                />
            )}

            {/* Empty state (Q1) */}
            {data && data.data.length === 0 && (
                <EmptyState
                    icon=""
                    title="Нет заказов"
                    description={
                        debouncedSearch || status || paymentStatus || paymentMethod
                            ? 'Попробуйте изменить фильтры'
                            : 'Заказы появятся после первой покупки'
                    }
                />
            )}

            {/* Table */}
            {data && data.data.length > 0 && (
                <>
                    <div className={styles.tableWrap}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Мероприятие</th>
                                    <th>Покупатель</th>
                                    <th>Кол-во</th>
                                    <th>Сумма</th>
                                    <th>Метод</th>
                                    <th>Статус</th>
                                    <th>Оплата</th>
                                    <th>Дата</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.data.map((order) => (
                                    <tr
                                        key={order.id}
                                        onClick={() => router.push(`/orders/${order.id}`)}
                                    >
                                        <td>
                                            <span className={styles.orderId}>
                                                {order.id.slice(0, 8)}…
                                            </span>
                                        </td>
                                        <td>{order.event?.title ?? '—'}</td>
                                        <td>
                                            <div className={styles.buyerInfo}>
                                                <span className={styles.buyerEmail}>
                                                    {order.buyerEmail ?? '—'}
                                                </span>
                                                {order.buyerPhone && (
                                                    <span className={styles.buyerPhone}>
                                                        {order.buyerPhone}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td>{order.quantity}</td>
                                        <td>
                                            <span className={styles.amount}>
                                                {formatAmount(order.totalAmount, order.currency)}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={styles.method}>{order.paymentMethod}</span>
                                        </td>
                                        <td>
                                            <Badge variant={order.status as OrderStatus} />
                                        </td>
                                        <td>
                                            <Badge variant={order.paymentStatus as PaymentStatus} />
                                        </td>
                                        <td>{formatDate(order.createdAt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination (Q2) */}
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
