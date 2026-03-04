'use client';

import React, { useState, use } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { fetcher } from '@/lib/api';
import { API_BASE_URL } from '@/lib/constants';
import { LiveDashboard } from '@/components/features/LiveDashboard';
import { ScanLogTable } from '@/components/features/ScanLogTable';
import { Button } from '@/components/ui/Button';
import type { EventDetail, ScanLogsResponse } from '@/types';
import styles from '../page.module.css';

export default function LivePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState<{ result?: string; gateId?: string }>({});
    const [showLogs, setShowLogs] = useState(false);

    const { data: event } = useSWR<EventDetail>(`/events/${id}`, fetcher);

    const queryParams = new URLSearchParams({
        page: String(page),
        limit: '50',
        ...(filters.result ? { result: filters.result } : {}),
        ...(filters.gateId ? { gateId: filters.gateId } : {}),
    });

    const { data: logsData } = useSWR<ScanLogsResponse>(
        showLogs ? `/events/${id}/scan-logs?${queryParams}` : null,
        fetcher,
        { refreshInterval: showLogs ? 5000 : 0 },
    );

    const handleExport = () => {
        const url = `/events/${id}/scan-logs/export?${queryParams}`;
        window.open(`${API_BASE_URL}${url}`);
    };

    return (
        <div className={styles.page}>
            <Link href={`/events/${id}`} className={styles.backLink}>
                ← Назад к мероприятию
            </Link>

            {/* Live Dashboard */}
            <LiveDashboard
                eventId={id}
                eventTitle={event?.title || 'Загрузка...'}
            />

            {/* Toggle Logs */}
            <div className={styles.footerActions}>
                <Button
                    variant={showLogs ? 'primary' : 'secondary'}
                    onClick={() => setShowLogs(!showLogs)}
                >
                    📊 {showLogs ? 'Скрыть логи' : 'Показать все логи'}
                </Button>
            </div>

            {/* Scan Logs Table */}
            {showLogs && logsData && (
                <ScanLogTable
                    logs={logsData.data}
                    total={logsData.meta.total}
                    page={page}
                    limit={50}
                    onPageChange={setPage}
                    onFilterChange={(f) => {
                        setFilters(f);
                        setPage(1);
                    }}
                    onExport={handleExport}
                />
            )}
        </div>
    );
}
