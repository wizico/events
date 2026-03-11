'use client';

import { useEffect, useState, useCallback } from 'react';
import { Link } from '@/i18n/navigation';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { fetchMyTickets, ApiError } from '@/lib/api';
import { getSessionCookie, clearSessionCookie } from '@/lib/auth';
import { STATUS_BADGE_MAP } from '@/lib/ticket-status';
import { Spinner } from '@/components/ui/Spinner';
import { Badge } from '@/components/ui/Badge';
import { useFormatters } from '@/i18n/useFormatters';
import type { WalletTicket } from '@/lib/types';
import styles from './page.module.css';

type TabFilter = 'all' | 'active' | 'used' | 'revoked';
const TAB_KEYS: TabFilter[] = ['all', 'active', 'used', 'revoked'];

export default function MyTicketsPage() {
    const t = useTranslations('my.tickets');
    const ts = useTranslations('ticketStatus');
    const tc = useTranslations('common.errors');
    const { formatDate, formatTime } = useFormatters();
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
                setError(tc('sessionExpired'));
                return;
            }

            try {
                const data = await fetchMyTickets(jwt);
                const list = Array.isArray(data) ? data : [data];
                setTickets(list);
            } catch (error_) {
                if (error_ instanceof ApiError && error_.status === 403) {
                    setTickets([]);
                } else {
                    throw error_;
                }
            }
        } catch (err: unknown) {
            if (err instanceof Error && err.message.includes('401')) {
                clearSessionCookie();
                setError(tc('sessionExpired'));
                return;
            }
            const msg = err instanceof Error ? err.message : tc('loadFailed');
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, [tc]);

    useEffect(() => {
        loadTickets();
    }, [loadTickets]);

    const filteredTickets = tickets.filter(
        (ticket) => activeTab === 'all' || ticket.status === activeTab,
    );

    return (
        <div className={styles.ticketsPage}>
            <h1 className="pageTitle">{t('title')}</h1>

            <div className={styles.tabs}>
                {TAB_KEYS.map((key) => (
                    <button
                        key={key}
                        className={`${styles.tab} ${activeTab === key ? styles.tabActive : ''}`}
                        onClick={() => setActiveTab(key)}
                    >
                        {t(`tabs.${key}`)}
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
                        {t('retry')}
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
                                    {ticket.seat && ` · ${t('seat')} ${ticket.seat}`}
                                </div>
                            </div>
                            <div className={styles.ticketActions}>
                                <Badge variant={STATUS_BADGE_MAP[ticket.status as keyof typeof STATUS_BADGE_MAP] ?? 'default'}>
                                    {ts(ticket.status as 'active' | 'used' | 'expired' | 'cancelled' | 'revoked')}
                                </Badge>
                                {ticket.status === 'active' && (
                                    <span className={styles.viewQrBtn}>
                                        {t('qrCode')}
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
                        {activeTab === 'all' ? t('empty') : t('emptyCategory')}
                    </h3>
                    <Link href="/" className={styles.emptyLink}>
                        {t('goToCatalog')}
                    </Link>
                </div>
            )}
        </div>
    );
}
