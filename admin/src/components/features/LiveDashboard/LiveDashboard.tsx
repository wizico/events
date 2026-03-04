'use client';

import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { useSocket } from '@/lib/useSocket';
import type { ScanEvent } from '@/types';
import styles from './LiveDashboard.module.css';

interface LiveDashboardProps {
    eventId: string;
    eventTitle: string;
}

const RESULT_ICONS: Record<string, string> = {
    valid: '✅',
    used: '❌',
    invalid: '❌',
};

export function LiveDashboard({ eventId, eventTitle }: LiveDashboardProps) {
    const [soundEnabled, setSoundEnabled] = useState(true);
    const { stats, feed, connected, reconnecting } = useSocket(eventId, soundEnabled);

    const maxGateValue = Math.max(...Object.values(stats.byGate), 1);

    const connectionStatus = reconnecting
        ? 'reconnecting'
        : connected
            ? 'connected'
            : 'disconnected';

    return (
        <div className={styles.dashboard}>
            {/* Header */}
            <div className={styles.dashboardHeader}>
                <div className={styles.headerLeft}>
                    <h2 className={styles.title}>🎯 {eventTitle}</h2>
                </div>
                <div className={styles.headerRight}>
                    {/* Sound toggle */}
                    <button
                        className={styles.soundToggle}
                        onClick={() => setSoundEnabled(!soundEnabled)}
                        title={soundEnabled ? 'Отключить звук' : 'Включить звук'}
                        aria-label={soundEnabled ? 'Отключить звук' : 'Включить звук'}
                    >
                        {soundEnabled ? '🔊' : '🔇'}
                    </button>
                    {/* Connection status */}
                    <span
                        className={`${styles.liveIndicator} ${styles[connectionStatus]}`}
                        aria-label={`Connection status: ${connectionStatus}`}
                    >
                        <span className={styles.liveDot} />
                        {reconnecting ? 'Reconnecting...' : connected ? 'Live' : 'Offline'}
                    </span>
                </div>
            </div>

            {/* Stats Grid */}
            <div className={styles.statsGrid}>
                <Card noPadding>
                    <div className={`${styles.statCard} ${styles.statCardSuccess}`}>
                        <span className={styles.statIcon}>✅</span>
                        <span className={styles.statValue}>{stats.totalEntered}</span>
                        <span className={styles.statLabel}>Прошли</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={`${styles.statCard} ${styles.statCardInfo}`}>
                        <span className={styles.statIcon}>🎫</span>
                        <span className={styles.statValue}>{stats.totalTickets}</span>
                        <span className={styles.statLabel}>Всего</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={`${styles.statCard} ${styles.statCardPrimary}`}>
                        <span className={styles.statIcon}>📈</span>
                        <span className={styles.statValue}>{stats.flowPerMinute}</span>
                        <span className={styles.statLabel}>чел/мин</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={`${styles.statCard} ${styles.statCardDanger}`}>
                        <span className={styles.statIcon}>❌</span>
                        <span className={styles.statValue}>{stats.rejected}</span>
                        <span className={styles.statLabel}>Откл.</span>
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
                    <span className={styles.feedTitle}>
                        Последние сканирования
                        <span className={styles.feedSubtitle}> (WebSocket live)</span>
                    </span>
                    <div className={styles.feedList}>
                        {feed.length === 0 ? (
                            <div className={styles.emptyState}>
                                <div className={styles.emptyIcon}>📡</div>
                                <p>Ожидание сканирований...</p>
                                <p className={styles.emptyHint}>
                                    {connected
                                        ? 'WebSocket подключен. Данные появятся при первом сканировании.'
                                        : 'Подключение к серверу...'}
                                </p>
                            </div>
                        ) : (
                            feed.map((item: ScanEvent, index: number) => (
                                <div
                                    key={item.id || `${item.timestamp}-${index}`}
                                    className={`${styles.feedItem} ${item.result !== 'valid' ? styles.feedItemInvalid : ''}`}
                                >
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
