'use client';

import React, { useMemo, use, useCallback } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import useSWR from 'swr';
import { fetcher } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import type { SalesAnalytics, AttendanceAnalytics, EventDetail } from '@/types';
import styles from './page.module.css';

// SSR-safe dynamic imports for Recharts components
const DailySalesChart = dynamic(() => import('./charts/DailySalesChart'), { ssr: false });
const FunnelChart = dynamic(() => import('./charts/FunnelChart'), { ssr: false });
const Heatmap = dynamic(() => import('./charts/Heatmap'), { ssr: false });

function fmt(n: number): string {
    return n.toLocaleString('ru-RU');
}

function fmtPct(n: number): string {
    return `${(n * 100).toFixed(1)}%`;
}

function fmtCurrency(n: number): string {
    return `${n.toLocaleString('ru-RU')} ₸`;
}

export default function AnalyticsPage({
    params,
}: Readonly<{
    params: Promise<{ id: string }>;
}>) {
    const { id } = use(params);

    const { data: event } = useSWR<EventDetail>(
        `/events/${id}`, fetcher,
    );
    const { data: sales, error: salesError, mutate: mutateSales } = useSWR<SalesAnalytics>(
        `/analytics/events/${id}/sales`, fetcher, { refreshInterval: 60_000 },
    );
    const { data: attendance, error: attError, mutate: mutateAtt } = useSWR<AttendanceAnalytics>(
        `/analytics/events/${id}/attendance`, fetcher, { refreshInterval: 60_000 },
    );

    const isLoading = (!sales && !salesError) || (!attendance && !attError);
    const hasError = salesError || attError;

    // M3 fix: compute totalSold once, not per row
    const totalSold = useMemo(
        () => sales?.byTicketType.reduce((s, t) => s + t.sold, 0) ?? 0,
        [sales?.byTicketType],
    );

    // ─── CSV Export ──────────────────────────────────────

    const handleExportCsv = useCallback(() => {
        if (!sales) return;

        const bom = '\uFEFF';
        const headers = ['Тип билета', 'Продано', 'Выручка (₸)', '% от общей'].join(';');
        const rows = sales.byTicketType.map(t => {
            const pct = totalSold > 0 ? ((t.sold / totalSold) * 100).toFixed(1) : '0';
            return [t.name, t.sold, t.revenue, pct].join(';');
        });
        const summary = [
            '',
            ['Всего заказов', sales.totals.orders].join(';'),
            ['Выручка', sales.totals.revenue].join(';'),
            ['Конверсия', fmtPct(sales.conversion)].join(';'),
            ['Средний чек', sales.avgTicket].join(';'),
        ].join('\n');

        const csv = [headers, ...rows, '', summary].join('\n');
        const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `analytics-${id}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    }, [sales, id, totalSold]);

    // ─── Loading ─────────────────────────────────────────

    if (isLoading) {
        return (
            <div className={styles.page}>
                <Link href={`/events/${id}`} className={styles.backLink}>← Мероприятие</Link>
                <SkeletonDetail />
            </div>
        );
    }

    if (hasError) {
        return (
            <div className={styles.page}>
                <Link href={`/events/${id}`} className={styles.backLink}>← Мероприятие</Link>
                <ErrorState
                    message="Ошибка загрузки аналитики"
                    onRetry={() => { mutateSales(); mutateAtt(); }}
                />
            </div>
        );
    }

    if (!sales || !attendance) return null;

    const noData = sales.totals.orders === 0 && attendance.totalEntered === 0;

    return (
        <div className={styles.page}>
            <Link href={`/events/${id}`} className={styles.backLink}>← Мероприятие</Link>

            {/* Header */}
            <div className={styles.header}>
                <h1 className={styles.title}>Аналитика{event ? ` — ${event.title}` : ''}</h1>
            </div>

            {noData ? (
                <EmptyState
                    icon=""
                    title="Нет данных"
                    description="По этому мероприятию пока нет продаж или сканирований"
                />
            ) : (
                <>
                    {/* KPI Cards */}
                    <div className={styles.kpiGrid}>
                        <Card noPadding>
                            <div className={styles.kpiCard}>
                                <span className={styles.kpiEmoji}></span>
                                <span className={styles.kpiValue}>{fmt(sales.totals.ticketsSold)}</span>
                                <span className={styles.kpiLabel}>Продано</span>
                            </div>
                        </Card>
                        <Card noPadding>
                            <div className={styles.kpiCard}>
                                <span className={styles.kpiEmoji}></span>
                                <span className={styles.kpiValue}>{fmtCurrency(sales.totals.revenue)}</span>
                                <span className={styles.kpiLabel}>Выручка</span>
                            </div>
                        </Card>
                        <Card noPadding>
                            <div className={styles.kpiCard}>
                                <span className={styles.kpiEmoji}></span>
                                <span className={styles.kpiValue}>{fmtPct(sales.conversion)}</span>
                                <span className={styles.kpiLabel}>Конверсия</span>
                            </div>
                        </Card>
                        <Card noPadding>
                            <div className={styles.kpiCard}>
                                <span className={styles.kpiEmoji}>🧾</span>
                                <span className={styles.kpiValue}>{fmtCurrency(sales.avgTicket)}</span>
                                <span className={styles.kpiLabel}>Средний чек</span>
                            </div>
                        </Card>
                    </div>

                    {/* Charts Row */}
                    <div className={styles.chartsGrid}>
                        <div className={styles.chartWrapper}>
                            <h3 className={styles.chartTitle}>Продажи по дням</h3>
                            <DailySalesChart data={sales.dailySales} />
                        </div>
                        <div className={styles.chartWrapper}>
                            <h3 className={styles.chartTitle}>Воронка заказов</h3>
                            <FunnelChart funnel={sales.funnel} />
                        </div>
                    </div>

                    {/* M4: Attendance Heatmap — extracted component */}
                    {attendance.heatmap.length > 0 && (
                        <div className={styles.section}>
                            <h2 className={styles.sectionTitle}>🔥 Входы по времени (15 мин)</h2>
                            <div className={styles.chartWrapper}>
                                <Heatmap data={attendance.heatmap} />
                            </div>
                        </div>
                    )}

                    {/* Ticket Type Table */}
                    {sales.byTicketType.length > 0 && (
                        <div className={styles.section}>
                            <h2 className={styles.sectionTitle}>По типам билетов</h2>
                            <div className={styles.chartWrapper}>
                                <table className={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>Тип</th>
                                            <th>Продано</th>
                                            <th>Выручка</th>
                                            <th>Доля</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {/* M3 fix: totalSold computed once above via useMemo */}
                                        {sales.byTicketType.map(tt => {
                                            const pct = totalSold > 0 ? ((tt.sold / totalSold) * 100).toFixed(1) : '0';
                                            return (
                                                <tr key={tt.id}>
                                                    <td>{tt.name}</td>
                                                    <td>{fmt(tt.sold)}</td>
                                                    <td>{fmtCurrency(tt.revenue)}</td>
                                                    <td>{pct}%</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Gate Breakdown */}
                    {attendance.byGate.length > 0 && (
                        <div className={styles.section}>
                            <h2 className={styles.sectionTitle}>По гейтам</h2>
                            <div className={styles.chartWrapper}>
                                <table className={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>Гейт</th>
                                            <th>Входов</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {attendance.byGate.map(g => (
                                            <tr key={g.gateId}>
                                                <td>{g.gateId}</td>
                                                <td>{fmt(g.count)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* Footer */}
            <div className={styles.footerActions}>
                <Button variant="secondary" onClick={handleExportCsv} disabled={!sales || sales.totals.orders === 0}>
                    Скачать CSV
                </Button>
                <Link href={`/events/${id}`}>
                    <Button variant="ghost">← Назад</Button>
                </Link>
            </div>
        </div>
    );
}
