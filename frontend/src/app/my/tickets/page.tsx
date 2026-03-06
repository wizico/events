'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { fetchMyTicket } from '@/lib/api';
import { getSessionCookie, clearSessionCookie } from '@/lib/auth';
import { STATUS_BADGE_MAP, STATUS_LABEL } from '@/lib/ticket-status';
import { Spinner } from '@/components/ui/Spinner';
import { Badge } from '@/components/ui/Badge';
import { formatDate, formatTime } from '@/lib/formatters';
import type { WalletTicket } from '@/lib/types';
import styles from './page.module.css';

type TabFilter = 'all' | 'active' | 'used' | 'revoked';

export default function MyTicketsPage() {
    const [ticket, setTicket] = useState<WalletTicket | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<TabFilter>('all');

    const loadTicket = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const jwt = getSessionCookie();
            if (!jwt) {
                setError('Сессия истекла. Перейдите заново по ссылке из email.');
                return;
            }
            const data = await fetchMyTicket(jwt);
            setTicket(data);
        } catch (err: unknown) {
            // FIX M5: handle 401 by clearing cookie
            if (err instanceof Error && err.message.includes('401')) {
                clearSessionCookie();
                setError('Сессия истекла. Перейдите заново по ссылке из email.');
                return;
            }
            const msg = err instanceof Error ? err.message : 'Не удалось загрузить билет';
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadTicket();
    }, [loadTicket]);

    const tabs: { key: TabFilter; label: string }[] = [
        { key: 'all', label: 'Все' },
        { key: 'active', label: 'Активные' },
        { key: 'used', label: 'Прошедшие' },
        { key: 'revoked', label: 'Отменённые' },
    ];

    const showTicket =
        ticket &&
        (activeTab === 'all' || ticket.status === activeTab);

    return (
        <div className={styles.ticketsPage}>
            <h1 className="pageTitle">Мои билеты</h1>

            <div className={styles.tabs}>
                {tabs.map((tab) => (
                    <button
                        key={tab.key}
                        className={`${styles.tab} ${activeTab === tab.key ? styles.tabActive : ''}`}
                        onClick={() => setActiveTab(tab.key)}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {loading && (
                <div className={styles.loadingCenter}>
                    <Spinner size="lg" />
                </div>
            )}

            {error && (
                <div className={styles.errorBox}>
                    <p>{error}</p>
                    <button className={styles.retryBtn} onClick={loadTicket}>
                        Попробовать снова
                    </button>
                </div>
            )}

            {!loading && !error && showTicket && (
                <Link
                    href={`/my/tickets/${ticket.id}`}
                    className={styles.ticketCard}
                >
                    {/* FIX M2: next/image instead of raw <img> */}
                    {ticket.event.imageUrl && (
                        <Image
                            className={styles.ticketImage}
                            src={ticket.event.imageUrl}
                            alt={ticket.event.title}
                            width={240}
                            height={160}
                            unoptimized
                        />
                    )}
                    <div className={styles.ticketInfo}>
                        <div className={styles.ticketEventTitle}>
                            {ticket.event.title}
                        </div>
                        <div className={styles.ticketMeta}>
                            <span>{formatDate(ticket.event.startAt)}</span>
                            <span className={styles.ticketMetaDot}>
                                {formatTime(ticket.event.startAt)}
                            </span>
                            <span className={styles.ticketMetaDot}>
                                {ticket.event.venue}
                            </span>
                        </div>
                        <div className={styles.ticketType}>
                            {ticket.ticketType.name}
                            {ticket.seat && ` · Место ${ticket.seat}`}
                        </div>
                    </div>
                    <div className={styles.ticketActions}>
                        <Badge variant={STATUS_BADGE_MAP[ticket.status as keyof typeof STATUS_BADGE_MAP] ?? 'default'}>
                            {STATUS_LABEL[ticket.status as keyof typeof STATUS_LABEL] ?? ticket.status}
                        </Badge>
                        {ticket.status === 'active' && (
                            <span className={styles.viewQrBtn}>
                                QR-код →
                            </span>
                        )}
                    </div>
                </Link>
            )}

            {!loading && !error && !showTicket && (
                <div className={styles.emptyState}>
                    <svg
                        className={styles.emptyIcon}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                    >
                        <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
                    </svg>
                    <h3 className={styles.emptyTitle}>
                        Нет билетов
                    </h3>
                    <p className={styles.emptyText}>
                        {activeTab === 'all'
                            ? 'У вас пока нет билетов в этом кошельке.'
                            : `Нет билетов в категории «${tabs.find((t) => t.key === activeTab)?.label}».`}
                    </p>
                    <Link href="/" className={styles.emptyLink}>
                        Перейти к афише →
                    </Link>
                </div>
            )}
        </div>
    );
}
