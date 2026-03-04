'use client';

import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { ScanLog } from '@/types';
import styles from './ScanLogTable.module.css';

interface ScanLogTableProps {
    logs: ScanLog[];
    total: number;
    page: number;
    limit: number;
    onPageChange: (page: number) => void;
    onFilterChange?: (filters: { result?: string; gateId?: string }) => void;
    onExport?: () => void;
    gates?: string[];
}

export function ScanLogTable({
    logs,
    total,
    page,
    limit,
    onPageChange,
    onFilterChange,
    onExport,
    gates = [],
}: ScanLogTableProps) {
    const [resultFilter, setResultFilter] = useState('');
    const [gateFilter, setGateFilter] = useState('');
    const totalPages = Math.ceil(total / limit);

    const handleFilterChange = (result: string, gate: string) => {
        setResultFilter(result);
        setGateFilter(gate);
        onFilterChange?.({ result: result || undefined, gateId: gate || undefined });
    };

    return (
        <div className={styles.wrapper}>
            {/* Filters */}
            <div className={styles.filters}>
                <div className={styles.filterGroup}>
                    <span className={styles.filterLabel}>Результат</span>
                    <select
                        className={styles.filterSelect}
                        value={resultFilter}
                        onChange={(e) => handleFilterChange(e.target.value, gateFilter)}
                    >
                        <option value="">Все</option>
                        <option value="valid">Valid</option>
                        <option value="used">Used</option>
                        <option value="invalid">Invalid</option>
                    </select>
                </div>
                <div className={styles.filterGroup}>
                    <span className={styles.filterLabel}>Gate</span>
                    <select
                        className={styles.filterSelect}
                        value={gateFilter}
                        onChange={(e) => handleFilterChange(resultFilter, e.target.value)}
                    >
                        <option value="">Все</option>
                        {gates.map((g) => (
                            <option key={g} value={g}>{g}</option>
                        ))}
                    </select>
                </div>
                {onExport && (
                    <Button variant="secondary" size="sm" onClick={onExport}>
                        📥 CSV
                    </Button>
                )}
            </div>

            {/* Table */}
            <Card noPadding>
                {logs.length === 0 ? (
                    <div className={styles.emptyState}>
                        <p>Нет записей</p>
                    </div>
                ) : (
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th>Время</th>
                                <th>Результат</th>
                                <th>Gate</th>
                                <th>Ticket ID</th>
                                <th>Сканер</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.map((log) => (
                                <tr key={log.id}>
                                    <td className={styles.mono}>
                                        {new Date(log.scannedAt).toLocaleString('ru-RU')}
                                    </td>
                                    <td>
                                        <Badge variant={log.result}>{log.result}</Badge>
                                    </td>
                                    <td className={styles.mono}>{log.gateId}</td>
                                    <td className={styles.mono}>
                                        {log.ticketId.slice(0, 8)}...
                                    </td>
                                    <td className={styles.mono}>
                                        {log.scannerWallet ? `${log.scannerWallet.slice(0, 6)}...` : '—'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Card>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className={styles.pagination}>
                    <span className={styles.pageInfo}>
                        Стр. {page} из {totalPages} (всего {total})
                    </span>
                    <div className={styles.pageButtons}>
                        <Button
                            variant="ghost"
                            size="sm"
                            disabled={page <= 1}
                            onClick={() => onPageChange(page - 1)}
                        >
                            ← Назад
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            disabled={page >= totalPages}
                            onClick={() => onPageChange(page + 1)}
                        >
                            Вперёд →
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
