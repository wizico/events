'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { fetchMyTickets, fetchMyTicket, ApiError } from '@/lib/api';
import { getSessionCookie, clearSessionCookie } from '@/lib/auth';
import { STATUS_BADGE_MAP, STATUS_LABEL } from '@/lib/ticket-status';
import { Spinner } from '@/components/ui/Spinner';
import { Badge } from '@/components/ui/Badge';
import { formatDate, formatTime } from '@/lib/formatters';
import type { WalletTicket } from '@/lib/types';
import styles from './page.module.css';

type TabFilter = 'all' | 'active' | 'used' | 'revoked';

export default function MyTicketsPage() {
    const [tickets, setTickets] = useState<WalletTicket[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<TabFilter>('all');

    const loadTickets = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const jwt = getSessionCookie();
            if (!jwt) {
                setError('Сессия истекла. Войдите заново.');
                return;
            }

            // Try buyer mode first (multiple tickets), fall back to attendee (single ticket)
            try {
                const data = await fetchMyTickets(jwt);
                const list = Array.isArray(data) ? data : [data];
                setTickets(list);
            } catch (error_) {
                // Only fallback to attendee mode on 403 (wrong role)
                if (error_ instanceof ApiError && error_.status === 403) {
                    const single = await fetchMyTicket(jwt);
                    setTickets(single ? [single] : []);
                } else {
                    throw error_;
                }
            }
        } catch (err: unknown) {
            if (err instanceof Error && err.message.includes('401')) {
                clearSessionCookie();
                setError('Сессия истекла. Войдите заново.');
                return;
            }
            const msg = err instanceof Error ? err.message : 'Не удалось загрузить билеты';
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadTickets();
    }, [loadTickets]);

    const tabs: { key: TabFilter; label: string }[] = [
        { key: 'all', label: 'Все' },
        { key: 'active', label: 'Активные' },
        { key: 'used', label: 'Прошедшие' },
        { key: 'revoked', label: 'Отменённые' },
    ];

    const filteredTickets = tickets.filter(
        (t) => activeTab === 'all' || t.status === activeTab,
    );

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
                    <button className={styles.retryBtn} onClick={loadTickets}>
                        Попробовать снова
                    </button>
                </div>
            )}

            {!loading && !error && filteredTickets.length > 0 && (
                <div className={styles.ticketGrid}>
                    {filteredTickets.map((ticket) => (
                        <Link
                            key={ticket.id}
                            href={`/my/tickets/${ticket.id}`}
                            className={styles.ticketCard}
                        >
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
                    ))}
                </div>
            )}

            {!loading && !error && filteredTickets.length === 0 && (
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
                            ? 'У вас пока нет билетов.'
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
