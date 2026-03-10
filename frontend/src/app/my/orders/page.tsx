'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { fetchMyOrders, refundOrder as refundOrderApi, ApiError } from '@/lib/api';
import { getSessionCookie, clearSessionCookie } from '@/lib/auth';
import { Spinner } from '@/components/ui/Spinner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDate, formatTime } from '@/lib/formatters';
import styles from './page.module.css';

interface BuyerOrder {
    id: string;
    status: string;
    paymentStatus: string;
    paymentMethod: string;
    quantity: number;
    totalAmount: number | null;
    currency: string;
    paidAt: string | null;
    refundReason: string | null;
    refundedAt: string | null;
    createdAt: string;
    event: {
        id: string;
        title: string;
        venue: string | null;
        startAt: string;
        endAt: string | null;
        imageUrl: string | null;
    };
    items: {
        id: string;
        ticketTypeName: string | null;
        seat: string | null;
    }[];
}

type StatusFilter = 'all' | 'completed' | 'pending' | 'cancelled';

const STATUS_MAP: Record<string, { label: string; variant: string }> = {
    completed: { label: 'Оплачен', variant: 'success' },
    pending: { label: 'Ожидает', variant: 'warning' },
    cancelled: { label: 'Отменён', variant: 'cancelled' },
    expired: { label: 'Просрочен', variant: 'default' },
    refunded: { label: 'Возвращён', variant: 'info' },
};

const PAYMENT_METHODS: Record<string, string> = {
    kaspi: 'Kaspi',
    stripe: 'Карта',
    cloudpayments: 'Карта',
    sol: 'SOL',
    free: 'Бесплатно',
};

/** Refund window: 72 hours in ms */
const REFUND_WINDOW_MS = 72 * 60 * 60 * 1000;

function formatAmount(amount: number | null, currency: string): string {
    if (amount === null || amount === undefined) return 'Бесплатно';
    const formatted = new Intl.NumberFormat('ru-KZ').format(amount);
    return `${formatted} ${currency}`;
}

/** Check if this order can show the refund button at all */
function canShowRefundButton(order: BuyerOrder): boolean {
    if (order.status !== 'completed') return false;
    if (order.paymentStatus === 'refunded') return false;
    if (!order.paidAt) return false;
    return true;
}

/** If refund is not allowed, return the reason (for disabled tooltip) */
function getRefundDisabledReason(order: BuyerOrder): string | null {
    if (new Date(order.event.startAt) <= new Date()) {
        return 'Мероприятие уже началось';
    }
    const windowEnd = new Date(new Date(order.paidAt!).getTime() + REFUND_WINDOW_MS);
    if (new Date() >= windowEnd) {
        return 'Окно возврата (72 ч) истекло';
    }
    return null; // refund allowed
}

export default function MyOrdersPage() {
    const [orders, setOrders] = useState<BuyerOrder[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<StatusFilter>('all');

    // Refund modal state
    const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
    const [refundReason, setRefundReason] = useState('');
    const [refunding, setRefunding] = useState(false);
    const [refundSuccess, setRefundSuccess] = useState(false);
    const [refundError, setRefundError] = useState<string | null>(null);

    const loadOrders = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const jwt = getSessionCookie();
            if (!jwt) {
                setError('Сессия истекла. Войдите заново.');
                return;
            }
            const data = await fetchMyOrders(jwt);
            setOrders(Array.isArray(data) ? data : []);
        } catch (err: unknown) {
            if (err instanceof ApiError && err.status === 401) {
                clearSessionCookie();
                setError('Сессия истекла. Войдите заново.');
                return;
            }
            // Buyer role required — stale session, prompt re-login
            if (err instanceof ApiError && err.status === 403) {
                clearSessionCookie();
                setError('Для просмотра заказов войдите через ссылку покупателя.');
                return;
            }
            const msg = err instanceof Error ? err.message : 'Не удалось загрузить заказы';
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadOrders();
    }, [loadOrders]);

    const openRefundModal = (orderId: string) => {
        setRefundOrderId(orderId);
        setRefundReason('');
        setRefundSuccess(false);
        setRefundError(null);
    };

    const closeRefundModal = () => {
        if (refunding) return;
        setRefundOrderId(null);
        setRefundReason('');
        setRefundSuccess(false);
        setRefundError(null);
    };

    const handleRefund = useCallback(async () => {
        if (!refundOrderId) return;
        setRefunding(true);
        setRefundError(null);
        try {
            await refundOrderApi(refundOrderId, refundReason || undefined);
            setRefundSuccess(true);
            // Update local state
            setOrders((prev) =>
                prev.map((o) =>
                    o.id === refundOrderId
                        ? {
                            ...o,
                            status: 'cancelled',
                            paymentStatus: 'refunded',
                            refundedAt: new Date().toISOString(),
                            refundReason: refundReason || 'Buyer requested refund',
                        }
                        : o,
                ),
            );
        } catch (err) {
            if (err instanceof ApiError) {
                setRefundError(err.message);
            } else {
                setRefundError('Ошибка при возврате средств');
            }
        } finally {
            setRefunding(false);
        }
    }, [refundOrderId, refundReason]);

    const tabs: { key: StatusFilter; label: string }[] = [
        { key: 'all', label: 'Все' },
        { key: 'completed', label: 'Оплаченные' },
        { key: 'pending', label: 'В ожидании' },
        { key: 'cancelled', label: 'Отменённые' },
    ];

    const filteredOrders = orders.filter(
        (o) => activeTab === 'all' || o.status === activeTab,
    );

    return (
        <div className={styles.ordersPage}>
            <h1 className="pageTitle">Мои заказы</h1>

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
                    <button className={styles.retryBtn} onClick={loadOrders}>
                        Попробовать снова
                    </button>
                </div>
            )}

            {!loading && !error && filteredOrders.length > 0 && (
                <div className={styles.ordersList}>
                    {filteredOrders.map((order) => {
                        const statusInfo = STATUS_MAP[order.paymentStatus] || STATUS_MAP[order.status] || { label: order.status, variant: 'default' };
                        const isRefunded = !!order.refundedAt;
                        const showRefundBtn = canShowRefundButton(order);
                        const refundDisabledReason = showRefundBtn ? getRefundDisabledReason(order) : null;
                        return (
                            <div key={order.id} className={styles.orderCard}>
                                <div className={styles.orderHeader}>
                                    <div className={styles.orderEvent}>
                                        <div className={styles.orderEventTitle}>
                                            {order.event.title}
                                        </div>
                                        <div className={styles.orderMeta}>
                                            <span>{formatDate(order.event.startAt)}</span>
                                            <span className={styles.orderMetaDot}>
                                                {formatTime(order.event.startAt)}
                                            </span>
                                            {order.event.venue && (
                                                <span className={styles.orderMetaDot}>
                                                    {order.event.venue}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className={styles.orderStatus}>
                                        {isRefunded ? (
                                            <Badge variant="info">Возвращён</Badge>
                                        ) : (
                                            <Badge variant={statusInfo.variant as 'success' | 'warning' | 'cancelled' | 'info' | 'default'}>
                                                {statusInfo.label}
                                            </Badge>
                                        )}
                                    </div>
                                </div>

                                <div className={styles.orderDetails}>
                                    <div className={styles.orderItems}>
                                        {order.items.map((item) => (
                                            <span key={item.id} className={styles.orderItem}>
                                                {item.ticketTypeName ?? 'Билет'}
                                                {item.seat && ` · ${item.seat}`}
                                            </span>
                                        ))}
                                    </div>
                                    <div className={styles.orderFooter}>
                                        <span className={styles.orderAmount}>
                                            {formatAmount(order.totalAmount, order.currency)}
                                        </span>
                                        <span className={styles.orderPayMethod}>
                                            {PAYMENT_METHODS[order.paymentMethod] ?? order.paymentMethod}
                                        </span>
                                        {showRefundBtn && (
                                            <button
                                                className={`${styles.refundBtn} ${refundDisabledReason ? styles.refundBtnDisabled : ''}`}
                                                onClick={() => !refundDisabledReason && openRefundModal(order.id)}
                                                disabled={!!refundDisabledReason}
                                                title={refundDisabledReason ?? 'Вернуть средства'}
                                                id={`refund-order-${order.id}`}
                                            >
                                                Вернуть
                                            </button>
                                        )}
                                        <span className={styles.orderDate}>
                                            {formatDate(order.createdAt)}
                                        </span>
                                    </div>
                                </div>

                                {isRefunded && order.refundReason && (
                                    <div className={styles.refundNote}>
                                        Причина возврата: {order.refundReason}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {!loading && !error && filteredOrders.length === 0 && (
                <div className={styles.emptyState}>
                    <svg
                        className={styles.emptyIcon}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                    >
                        <path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z" />
                        <path d="M15 3v4a2 2 0 0 0 2 2h4" />
                    </svg>
                    <h3 className={styles.emptyTitle}>
                        Нет заказов
                    </h3>
                    <p className={styles.emptyText}>
                        {activeTab === 'all'
                            ? 'У вас пока нет заказов.'
                            : `Нет заказов в категории «${tabs.find((t) => t.key === activeTab)?.label}».`}
                    </p>
                    <Link href="/" className={styles.emptyLink}>
                        Перейти к афише →
                    </Link>
                </div>
            )}

            {/* Refund Modal */}
            {refundOrderId && (
                <div className={styles.modalOverlay} onClick={closeRefundModal} role="presentation">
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
                                    onClick={closeRefundModal}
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
                                {refundError && (
                                    <div className={styles.refundErrorMsg}>
                                        {refundError}
                                    </div>
                                )}
                                <div className={styles.modalActions}>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={closeRefundModal}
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
        </div>
    );
}
