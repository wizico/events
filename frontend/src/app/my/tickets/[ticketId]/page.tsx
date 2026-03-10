'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { fetchMyTicket } from '@/lib/api';
import { getSessionCookie, clearSessionCookie } from '@/lib/auth';
import { STATUS_BADGE_MAP, STATUS_LABEL } from '@/lib/ticket-status';
import { Spinner } from '@/components/ui/Spinner';
import { Badge } from '@/components/ui/Badge';
import { TicketQrCode } from '@/components/wallet/TicketQrCode';
import { QrFullscreen } from '@/components/wallet/QrFullscreen';
import { formatDate, formatTime, truncateAddress } from '@/lib/formatters';
import type { WalletTicket } from '@/lib/types';
import styles from './page.module.css';

export default function TicketDetailPage() {
    const params = useParams();
    const ticketId = params.ticketId as string;
    const [ticket, setTicket] = useState<WalletTicket | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [fullscreenQr, setFullscreenQr] = useState<string | null>(null);
    const [jwt, setJwt] = useState('');

    const loadTicket = useCallback(async () => {
        if (!ticketId) return;
        setLoading(true);
        setError(null);
        try {
            const token = getSessionCookie();
            if (!token) {
                setError('Сессия истекла. Перейдите заново по ссылке из email.');
                return;
            }
            setJwt(token);
            const data = await fetchMyTicket(token, ticketId);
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
    }, [ticketId]);

    useEffect(() => {
        loadTicket();
    }, [loadTicket]);

    if (loading) {
        return (
            <div className={styles.loadingCenter}>
                <Spinner size="lg" />
            </div>
        );
    }

    if (error || !ticket) {
        return (
            <div className={styles.errorBox}>
                <p>{error || 'Билет не найден'}</p>
                <button className={styles.retryBtn} onClick={loadTicket}>
                    Попробовать снова
                </button>
            </div>
        );
    }

    return (
        <div className={styles.detailPage}>
            <Link href="/my/tickets" className={styles.backLink}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
                Назад к билетам
            </Link>

            {/* Event Hero */}
            <div className={styles.eventHero}>
                {/* FIX M2: next/image */}
                {ticket.event.imageUrl && (
                    <Image
                        className={styles.eventImage}
                        src={ticket.event.imageUrl}
                        alt={ticket.event.title}
                        width={400}
                        height={280}
                        unoptimized
                    />
                )}
                <div className={styles.eventInfo}>
                    <h1 className={styles.eventTitle}>{ticket.event.title}</h1>
                    <div className={styles.eventMeta}>
                        <div className={styles.eventMetaRow}>
                            <svg className={styles.metaIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                                <line x1="16" x2="16" y1="2" y2="6" />
                                <line x1="8" x2="8" y1="2" y2="6" />
                                <line x1="3" x2="21" y1="10" y2="10" />
                            </svg>
                            {formatDate(ticket.event.startAt)} · {formatTime(ticket.event.startAt)}
                            {ticket.event.endAt && ` — ${formatTime(ticket.event.endAt)}`}
                        </div>
                        <div className={styles.eventMetaRow}>
                            <svg className={styles.metaIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                                <circle cx="12" cy="10" r="3" />
                            </svg>
                            {ticket.event.venue}
                        </div>
                    </div>
                    <Badge variant={STATUS_BADGE_MAP[ticket.status as keyof typeof STATUS_BADGE_MAP] ?? 'default'}>
                        {STATUS_LABEL[ticket.status as keyof typeof STATUS_LABEL] ?? ticket.status}
                    </Badge>
                </div>
            </div>

            {/* Ticket Info */}
            <div className={styles.ticketInfoCard}>
                <div className={styles.ticketInfoGrid}>
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Тип билета</span>
                        <span className={styles.infoValue}>{ticket.ticketType.name}</span>
                    </div>
                    {ticket.seat && (
                        <div className={styles.infoItem}>
                            <span className={styles.infoLabel}>Место</span>
                            <span className={styles.infoValue}>{ticket.seat}</span>
                        </div>
                    )}
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Проходы</span>
                        <span className={styles.infoValue}>
                            {ticket.entryCount} / {ticket.ticketType.maxEntries}
                        </span>
                    </div>
                    {ticket.ticketType.priceFiat != null && (
                        <div className={styles.infoItem}>
                            <span className={styles.infoLabel}>Цена</span>
                            <span className={styles.infoValue}>
                                {ticket.ticketType.priceFiat.toLocaleString('ru-RU')} {ticket.ticketType.currency}
                            </span>
                        </div>
                    )}
                    {ticket.mintAddress && (
                        <div className={styles.infoItem}>
                            <span className={styles.infoLabel}>NFT Mint</span>
                            <span className={styles.mintAddress}>
                                {truncateAddress(ticket.mintAddress, 8, 6)}
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* QR Section */}
            <div className={styles.qrSection}>
                <h2 className={styles.qrSectionTitle}>QR-код для входа</h2>
                {ticket.status === 'active' ? (
                    <TicketQrCode
                        jwt={jwt}
                        ticketId={ticketId}
                        onFullscreen={(dataUrl) => setFullscreenQr(dataUrl)}
                    />
                ) : (
                    <div className={styles.qrDisabled}>
                        QR-код недоступен для билетов в статусе «{STATUS_LABEL[ticket.status as keyof typeof STATUS_LABEL] ?? ticket.status}»
                    </div>
                )}
            </div>

            {/* Fullscreen QR Overlay */}
            {fullscreenQr && (
                <QrFullscreen
                    qrDataUrl={fullscreenQr}
                    onClose={() => setFullscreenQr(null)}
                />
            )}
        </div>
    );
}
