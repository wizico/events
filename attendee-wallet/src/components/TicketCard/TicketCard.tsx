import { useRef, useState } from 'react';
import { QrCode } from '../QrCode/QrCode';
import type { QrCodeHandle } from '../QrCode/QrCode';
import { Countdown } from '../Countdown/Countdown';
import { VerificationBadge } from '../VerificationBadge/VerificationBadge';
import { ExportButton } from '../ExportButton/ExportButton';
import { SellModal } from '../SellModal/SellModal';
import { createListing } from '../../api/client';
import type { TicketData, QrData } from '../../types';
import styles from './TicketCard.module.css';

interface TicketCardProps {
    ticket: TicketData;
    qr: QrData | null;
    secondsLeft: number;
    qrLoading: boolean;
}

function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

export function TicketCard({ ticket, qr, secondsLeft, qrLoading }: TicketCardProps) {
    const qrRef = useRef<QrCodeHandle>(null);
    const [showSell, setShowSell] = useState(false);
    const isUrgent = secondsLeft <= 30;

    const handleSell = async (price: number, currency: string) => {
        await createListing(ticket.id, price, currency);
    };

    return (
        <>
            <div className={styles.card}>
                {/* Header: Event info */}
                <div className={styles.header}>
                    <div className={styles.eventIcon}>🎵</div>
                    <h1 className={styles.eventTitle}>{ticket.event.title}</h1>
                    <div className={styles.eventMeta}>
                        <span className={styles.metaItem}>
                            📅 {formatDate(ticket.event.startAt)}
                        </span>
                        {ticket.event.venue && (
                            <>
                                <span className={styles.divider}>·</span>
                                <span className={styles.metaItem}>
                                    📍 {ticket.event.venue}
                                </span>
                            </>
                        )}
                    </div>
                </div>

                {/* QR Code */}
                <div className={styles.qrSection}>
                    <QrCode
                        ref={qrRef}
                        payload={qr?.qrPayload ?? null}
                        size={220}
                        isUrgent={isUrgent}
                        loading={qrLoading}
                    />
                </div>

                {/* Ticket type + seat */}
                <div className={styles.ticketInfo}>
                    <span>🎫 {ticket.ticketType.name}</span>
                    {ticket.seat && (
                        <>
                            <span className={styles.divider}>|</span>
                            <span>Место: {ticket.seat}</span>
                        </>
                    )}
                </div>

                {/* Countdown */}
                <div className={styles.qrSection}>
                    <Countdown secondsLeft={secondsLeft} />
                </div>

                {/* Separator */}
                <hr className={styles.separator} />

                {/* On-chain badge */}
                <div className={styles.badgeSection}>
                    <VerificationBadge mintAddress={ticket.mintAddress} />
                </div>

                {/* Actions: Sell + Export */}
                <div className={styles.actions}>
                    {ticket.ticketType.transferable && (
                        <button
                            className={styles.sellBtn}
                            onClick={() => setShowSell(true)}
                            type="button"
                            aria-label="Продать билет"
                        >
                            🔄 Продать
                        </button>
                    )}
                    <ExportButton qrRef={qrRef} eventTitle={ticket.event.title} />
                </div>
            </div>

            {/* Sell Modal */}
            {showSell && (
                <SellModal
                    ticketId={ticket.id}
                    ticketType={ticket.ticketType.name}
                    onClose={() => setShowSell(false)}
                    onSubmit={handleSell}
                />
            )}
        </>
    );
}
