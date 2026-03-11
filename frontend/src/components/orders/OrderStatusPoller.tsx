'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { fetchOrder, cancelOrder as cancelOrderApi, refundOrder as refundOrderApi, ApiError } from '@/lib/api';
import { useFormatters } from '@/i18n/useFormatters';
import type { OrderStatusDto } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { CountdownTimer } from '@/components/checkout/CountdownTimer';
import styles from './OrderStatusPage.module.css';

const PROGRESS_KEYS = ['created', 'payment', 'confirmation', 'minting', 'completed'] as const;

/** Refund window: 72 hours in ms */
const REFUND_WINDOW_MS = 72 * 60 * 60 * 1000;

function getProgressIndex(order: OrderStatusDto): number {
    if (order.status === 'completed') return 4;
    if (order.mintStatus === 'minting') return 3;
    if (order.paymentStatus === 'paid') return 2;
    if (order.paymentStatus === 'processing') return 1;
    return 0;
}

/** Check if refund is still available (72h from paidAt, event not started) */
function isRefundAvailable(order: OrderStatusDto): boolean {
    if (order.status !== 'completed') return false;
    if (order.paymentStatus === 'refunded') return false;
    if (!order.paidAt) return false;
    if (order.event?.startAt && new Date(order.event.startAt) <= new Date()) return false;
    const windowEnd = new Date(new Date(order.paidAt).getTime() + REFUND_WINDOW_MS);
    return new Date() < windowEnd;
}

interface OrderStatusPollerProps {
    initialOrder: OrderStatusDto;
}

export function OrderStatusPoller({ initialOrder }: Readonly<OrderStatusPollerProps>) {
    const t = useTranslations('orders');
    const tc = useTranslations('checkout');
    const router = useRouter();
    const { formatPrice, formatDate, formatTime } = useFormatters();
    const [order, setOrder] = useState<OrderStatusDto>(initialOrder);
    const [error, setError] = useState<string | null>(null);
    const [cancelling, setCancelling] = useState(false);

    // Refund state
    const [showRefundModal, setShowRefundModal] = useState(false);
    const [refunding, setRefunding] = useState(false);
    const [refundSuccess, setRefundSuccess] = useState(false);
    const [refundReason, setRefundReason] = useState('');

    const isTerminal = ['completed', 'expired', 'cancelled', 'failed'].includes(order.status);
    const isRefunded = order.paymentStatus === 'refunded';
    const canRefund = isRefundAvailable(order);
    const progressIdx = getProgressIndex(order);

    // Poll every 3 seconds
    useEffect(() => {
        if (isTerminal) return;

        const interval = setInterval(async () => {
            try {
                const updated = await fetchOrder(order.orderId);
                setOrder(updated);

                if (updated.status === 'completed') {
                    router.push(`/orders/${order.orderId}/success`);
                }
            } catch {
                // Silently retry
            }
        }, 3000);

        return () => clearInterval(interval);
    }, [order.orderId, isTerminal, router]);

    const handleCancel = useCallback(async () => {
        setCancelling(true);
        try {
            await cancelOrderApi(order.orderId);
            setOrder((prev) => ({ ...prev, status: 'cancelled' }));
        } catch (err) {
            if (err instanceof ApiError) {
                setError(err.message);
            } else {
                setError(tc('cancelError'));
            }
        } finally {
            setCancelling(false);
        }
    }, [order.orderId, tc]);

    const handleRefund = useCallback(async () => {
        setRefunding(true);
        setError(null);
        try {
            await refundOrderApi(order.orderId, refundReason || undefined);
            setRefundSuccess(true);
            setOrder((prev) => ({
                ...prev,
                status: 'cancelled',
                paymentStatus: 'refunded',
                refundedAt: new Date().toISOString(),
            }));
        } catch (err) {
            if (err instanceof ApiError) {
                setError(err.message);
            } else {
                setError(t('refund.error'));
            }
        } finally {
            setRefunding(false);
        }
    }, [order.orderId, refundReason, t]);

    return (
        <div className={styles.container}>
            {/* Order ID */}
            <h1 className={styles.heading}>
                {t('title')} <code className={styles.orderCode}>{order.orderId.slice(0, 8)}</code>
            </h1>

            {/* Status badge */}
            {order.status === 'expired' && (
                <div className={styles.statusBadge} data-status="expired">{t('status.expired')}</div>
            )}
            {order.status === 'cancelled' && !isRefunded && (
                <div className={styles.statusBadge} data-status="cancelled">{t('status.cancelled')}</div>
            )}
            {isRefunded && (
                <div className={styles.statusBadge} data-status="refunded">{t('status.refunded')}</div>
            )}
            {order.status === 'failed' && (
                <div className={styles.statusBadge} data-status="failed">{t('status.failed')}</div>
            )}

            {/* Progress bar */}
            {!isTerminal && (
                <div className={styles.progressContainer} id="order-progress">
                    <div className={styles.progressTrack}>
                        {PROGRESS_KEYS.map((key, idx) => (
                            <div
                                key={key}
                                className={`${styles.progressStep} ${idx <= progressIdx ? styles.progressActive : ''} ${idx === progressIdx ? styles.progressCurrent : ''}`}
                            >
                                <div className={styles.progressDot}>
                                    {idx < progressIdx ? '✓' : idx + 1}
                                </div>
                                <span className={styles.progressLabel}>{t(`progress.${key}`)}</span>
                            </div>
                        ))}
                    </div>
                    <div className={styles.progressBar}>
                        <div
                            className={styles.progressFill}
                            style={{ width: `${(progressIdx / (PROGRESS_KEYS.length - 1)) * 100}%` }}
                        />
                    </div>
                </div>
            )}

            {/* Order details */}
            <div className={styles.details}>
                {order.event && (
                    <>
                        <h2 className={styles.eventTitle}>{order.event.title}</h2>
                        <div className={styles.meta}>
                            {order.event.startAt && (
                                <span>{formatDate(order.event.startAt)}, {formatTime(order.event.startAt)}</span>
                            )}
                            {order.event.venueName && (
                                <span>{order.event.venueName}</span>
                            )}
                        </div>
                    </>
                )}

                <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>{t('details.ticketType')}</span>
                    <span>{order.ticketType?.name ?? '—'}</span>
                </div>
                <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>{t('details.quantity')}</span>
                    <span>{order.quantity}</span>
                </div>
                {order.seat && (
                    <div className={styles.detailRow}>
                        <span className={styles.detailLabel}>{t('details.seat')}</span>
                        <span>{order.seat}</span>
                    </div>
                )}
                <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>{t('details.total')}</span>
                    <span className={styles.detailTotal}>
                        {formatPrice(order.priceBreakdown.total, order.currency)}
                    </span>
                </div>
                <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>{t('details.paymentMethod')}</span>
                    <span style={{ textTransform: 'capitalize' }}>{order.paymentMethod}</span>
                </div>
            </div>

            {/* Countdown + Cancel */}
            {order.status === 'pending' && (
                <div className={styles.actions}>
                    <div className={styles.timerBox}>
                        <span className={styles.timerLabel}>{t('timer')}</span>
                        <CountdownTimer
                            expiresAt={order.expiresAt}
                            onExpired={() => setOrder((prev) => ({ ...prev, status: 'expired' }))}
                        />
                    </div>

                    <Button
                        variant="danger"
                        size="sm"
                        onClick={handleCancel}
                        loading={cancelling}
                        id="cancel-order"
                    >
                        {tc('cancelOrder')}
                    </Button>
                </div>
            )}

            {/* Refund button */}
            {canRefund && (
                <div className={styles.actions}>
                    <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setShowRefundModal(true)}
                        id="refund-order"
                    >
                        {t('refund.button')}
                    </Button>
                </div>
            )}

            {/* Refund modal */}
            {showRefundModal && (
                <div className={styles.modalOverlay} onClick={() => !refunding && setShowRefundModal(false)} role="presentation">
                    <div className={styles.modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                        {refundSuccess ? (
                            <>
                                <div className={styles.modalIcon} data-status="success">✓</div>
                                <h3 className={styles.modalTitle}>{t('refund.success')}</h3>
                                <p className={styles.modalText}>
                                    {t('refund.successMessage')}
                                </p>
                                <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => setShowRefundModal(false)}
                                >
                                    {t('refund.close')}
                                </Button>
                            </>
                        ) : (
                            <>
                                <h3 className={styles.modalTitle}>{t('refund.title')}</h3>
                                <p className={styles.modalText}>
                                    {t('refund.confirm')}
                                </p>
                                <div className={styles.modalField}>
                                    <label className={styles.modalLabel} htmlFor="refund-reason">
                                        {t('refund.reason')}
                                    </label>
                                    <textarea
                                        id="refund-reason"
                                        className={styles.modalTextarea}
                                        value={refundReason}
                                        onChange={(e) => setRefundReason(e.target.value)}
                                        placeholder={t('refund.reasonPlaceholder')}
                                        maxLength={500}
                                        rows={3}
                                    />
                                </div>
                                <div className={styles.modalActions}>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setShowRefundModal(false)}
                                        disabled={refunding}
                                    >
                                        {t('refund.cancel')}
                                    </Button>
                                    <Button
                                        variant="danger"
                                        size="sm"
                                        onClick={handleRefund}
                                        loading={refunding}
                                        id="confirm-refund"
                                    >
                                        {t('refund.submit')}
                                    </Button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Polling indicator */}
            {!isTerminal && (
                <div className={styles.polling}>
                    <div className={styles.pollingDot} />
                    <span>{t('polling')}</span>
                </div>
            )}

            {error && <div className={styles.error}>{error}</div>}
        </div>
    );
}
