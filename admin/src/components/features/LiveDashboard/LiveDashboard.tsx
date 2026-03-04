'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Card } from '@/components/ui/Card';
import type { ScanEvent, LiveStats } from '@/types';
import styles from './LiveDashboard.module.css';

interface LiveDashboardProps {
    eventId: string;
    eventTitle: string;
    /* In a real app, this component would connect to WebSocket.
       For now we accept static data for scaffolding. */
    initialStats?: LiveStats;
    initialFeed?: ScanEvent[];
}

const RESULT_ICONS: Record<string, string> = {
    valid: '✅',
    used: '❌',
    invalid: '❌',
};

export function LiveDashboard({
    eventId,
    eventTitle,
    initialStats,
    initialFeed = [],
}: LiveDashboardProps) {
    const [stats, setStats] = useState<LiveStats>(
        initialStats || {
            totalEntered: 0,
            totalTickets: 0,
            flowPerMinute: 0,
            rejected: 0,
            byGate: {},
        },
    );
    const [feed, setFeed] = useState<ScanEvent[]>(initialFeed);
    const feedRef = useRef<HTMLDivElement>(null);

    // Placeholder for WebSocket connection (will be wired in next session)
    useEffect(() => {
        // TODO: Connect to Socket.IO /live namespace using eventId
        // const socket = io(WS_URL + '/live', { query: { token } });
        // socket.emit('join', { eventId });
        // socket.on('scan', (data) => setFeed(prev => [data, ...prev].slice(0, 50)));
        // socket.on('stats', (data) => setStats(data));
        // return () => { socket.disconnect(); };
        void eventId; // M4: acknowledged unused — needed for WS wiring
    }, [eventId]);

    const maxGateValue = Math.max(...Object.values(stats.byGate), 1);

    return (
        <div className={styles.dashboard}>
            {/* Header */}
            <div className={styles.dashboardHeader}>
                <h2>{eventTitle}</h2>
                <span className={styles.liveIndicator}>
                    <span className={styles.liveDot} />
                    Live
                </span>
            </div>

            {/* Stats Grid */}
            <div className={styles.statsGrid}>
                <Card noPadding>
                    <div className={styles.statCard}>
                        <span className={styles.statValue}>{stats.totalEntered}</span>
                        <span className={styles.statLabel}>Прошли</span>
                        <span className={styles.statIcon}>✅</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={styles.statCard}>
                        <span className={styles.statValue}>{stats.totalTickets}</span>
                        <span className={styles.statLabel}>Всего</span>
                        <span className={styles.statIcon}>🎫</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={styles.statCard}>
                        <span className={styles.statValue}>{stats.flowPerMinute}</span>
                        <span className={styles.statLabel}>чел/мин</span>
                        <span className={styles.statIcon}>📈</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={styles.statCard}>
                        <span className={styles.statValue}>{stats.rejected}</span>
                        <span className={styles.statLabel}>Откл.</span>
                        <span className={styles.statIcon}>❌</span>
                    </div>
                </Card>
            </div>

            {/* Gate Breakdown */}
            {Object.keys(stats.byGate).length > 0 && (
                <Card>
                    <div className={styles.gateSection}>
                        <span className={styles.gateTitle}>По гейтам:</span>
                        {Object.entries(stats.byGate).map(([gate, count]) => (
                            <div key={gate} className={styles.gateBar}>
                                <div className={styles.gateLabel}>
                                    <span className={styles.gateName}>{gate}</span>
                                    <span className={styles.gateValue}>
                                        {count} ({stats.totalEntered > 0 ? ((count / stats.totalEntered) * 100).toFixed(0) : 0}%)
                                    </span>
                                </div>
                                <div className={styles.gateTrack}>
                                    <div
                                        className={styles.gateFill}
                                        style={{ width: `${(count / maxGateValue) * 100}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            {/* Live Feed */}
            <Card>
                <div className={styles.feedSection}>
                    <span className={styles.feedTitle}>Последние сканирования (WebSocket live):</span>
                    <div className={styles.feedList} ref={feedRef}>
                        {feed.length === 0 ? (
                            <div className={styles.emptyState}>
                                <div className={styles.emptyIcon}>📡</div>
                                <p>Ожидание сканирований...</p>
                            </div>
                        ) : (
                            feed.map((item) => (
                                <div key={item.id} className={styles.feedItem}>
                                    <span className={styles.feedTime}>
                                        {new Date(item.timestamp).toLocaleTimeString('ru-RU')}
                                    </span>
                                    <span className={styles.feedResult}>
                                        {RESULT_ICONS[item.result] || '❓'}
                                    </span>
                                    <span className={styles.feedInfo}>
                                        {item.ticketType || 'Ticket'} {item.seat || ''}
                                    </span>
                                    <span className={styles.feedGate}>{item.gateId}</span>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </Card>
        </div>
    );
}
