'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { fetchOrder, cancelOrder as cancelOrderApi, refundOrder as refundOrderApi, ApiError } from '@/lib/api';
import { formatPrice, formatDate, formatTime } from '@/lib/formatters';
import type { OrderStatusDto } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { CountdownTimer } from '@/components/checkout/CountdownTimer';
import styles from './OrderStatusPage.module.css';

const PROGRESS_STEPS = [
    { key: 'created', label: 'Создан' },
    { key: 'payment', label: 'Оплата' },
    { key: 'confirmed', label: 'Подтверждение' },
    { key: 'minting', label: 'Минт NFT' },
    { key: 'completed', label: 'Готово' },
] as const;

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
    // Event must not have started
    if (order.event?.startAt && new Date(order.event.startAt) <= new Date()) return false;
    // Within 72h refund window
    const windowEnd = new Date(new Date(order.paidAt).getTime() + REFUND_WINDOW_MS);
    return new Date() < windowEnd;
}

interface OrderStatusPollerProps {
    initialOrder: OrderStatusDto;
}

export function OrderStatusPoller({ initialOrder }: Readonly<OrderStatusPollerProps>) {
    const router = useRouter();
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
                setError('Ошибка отмены заказа');
            }
        } finally {
            setCancelling(false);
        }
    }, [order.orderId]);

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
                setError('Ошибка при возврате средств');
            }
        } finally {
            setRefunding(false);
        }
    }, [order.orderId, refundReason]);

    return (
        <div className={styles.container}>
            {/* Order ID */}
            <h1 className={styles.heading}>
                Заказ <code className={styles.orderCode}>{order.orderId.slice(0, 8)}</code>
            </h1>

            {/* Status badge */}
            {order.status === 'expired' && (
                <div className={styles.statusBadge} data-status="expired">Заказ истёк</div>
            )}
            {order.status === 'cancelled' && !isRefunded && (
                <div className={styles.statusBadge} data-status="cancelled">Заказ отменён</div>
            )}
            {isRefunded && (
                <div className={styles.statusBadge} data-status="refunded">Средства возвращены</div>
            )}
            {order.status === 'failed' && (
                <div className={styles.statusBadge} data-status="failed">Ошибка</div>
            )}

            {/* Progress bar */}
            {!isTerminal && (
                <div className={styles.progressContainer} id="order-progress">
                    <div className={styles.progressTrack}>
                        {PROGRESS_STEPS.map((step, idx) => (
                            <div
                                key={step.key}
                                className={`${styles.progressStep} ${idx <= progressIdx ? styles.progressActive : ''} ${idx === progressIdx ? styles.progressCurrent : ''}`}
                            >
                                <div className={styles.progressDot}>
                                    {idx < progressIdx ? '✓' : idx + 1}
                                </div>
                                <span className={styles.progressLabel}>{step.label}</span>
                            </div>
                        ))}
                    </div>
                    <div className={styles.progressBar}>
                        <div
                            className={styles.progressFill}
                            style={{ width: `${(progressIdx / (PROGRESS_STEPS.length - 1)) * 100}%` }}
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
                    <span className={styles.detailLabel}>Тип билета</span>
                    <span>{order.ticketType?.name ?? '—'}</span>
                </div>
                <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>Количество</span>
                    <span>{order.quantity}</span>
                </div>
                {order.seat && (
                    <div className={styles.detailRow}>
                        <span className={styles.detailLabel}>Место</span>
                        <span>{order.seat}</span>
                    </div>
                )}
                <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>Сумма</span>
                    <span className={styles.detailTotal}>
                        {formatPrice(order.priceBreakdown.total, order.currency)}
                    </span>
                </div>
                <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>Оплата</span>
                    <span style={{ textTransform: 'capitalize' }}>{order.paymentMethod}</span>
                </div>
            </div>

            {/* Countdown + Cancel */}
            {order.status === 'pending' && (
                <div className={styles.actions}>
                    <div className={styles.timerBox}>
                        <span className={styles.timerLabel}>Истекает через:</span>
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
                        Отменить заказ
                    </Button>
                </div>
            )}

            {/* Refund button — shown on completed orders within 72h window */}
            {canRefund && (
                <div className={styles.actions}>
                    <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setShowRefundModal(true)}
                        id="refund-order"
                    >
                        Вернуть средства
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
                                <h3 className={styles.modalTitle}>Средства возвращены</h3>
                                <p className={styles.modalText}>
                                    Возврат успешно оформлен. Средства будут зачислены в течение 3–5 рабочих дней.
                                </p>
                                <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => setShowRefundModal(false)}
                                >
                                    Закрыть
                                </Button>
                            </>
                        ) : (
                            <>
                                <h3 className={styles.modalTitle}>Возврат средств</h3>
                                <p className={styles.modalText}>
                                    Вы уверены, что хотите вернуть средства за заказ?
                                    Билет будет аннулирован.
                                </p>
                                <div className={styles.modalField}>
                                    <label className={styles.modalLabel} htmlFor="refund-reason">
                                        Причина возврата (необязательно)
                                    </label>
                                    <textarea
                                        id="refund-reason"
                                        className={styles.modalTextarea}
                                        value={refundReason}
                                        onChange={(e) => setRefundReason(e.target.value)}
                                        placeholder="Укажите причину..."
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
                                        Отмена
                                    </Button>
                                    <Button
                                        variant="danger"
                                        size="sm"
                                        onClick={handleRefund}
                                        loading={refunding}
                                        id="confirm-refund"
                                    >
                                        Вернуть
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
                    <span>Обновляется автоматически</span>
                </div>
            )}

            {error && <div className={styles.error}>{error}</div>}
        </div>
    );
}
