'use client';

import { useEffect, useState, useCallback } from 'react';
import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { fetchMyOrders, refundOrder as refundOrderApi, ApiError } from '@/lib/api';
import { getSessionCookie, clearSessionCookie } from '@/lib/auth';
import { Spinner } from '@/components/ui/Spinner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useFormatters } from '@/i18n/useFormatters';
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
const TAB_KEYS: StatusFilter[] = ['all', 'completed', 'pending', 'cancelled'];

/** Refund window: 72 hours in ms */
const REFUND_WINDOW_MS = 72 * 60 * 60 * 1000;

function canShowRefundButton(order: BuyerOrder): boolean {
    if (order.status !== 'completed') return false;
    if (order.paymentStatus === 'refunded') return false;
    if (!order.paidAt) return false;
    return true;
}

export default function MyOrdersPage() {
    const t = useTranslations('my.orders');
    const tc = useTranslations('common.errors');
    const tr = useTranslations('orders.refund');
    const { formatDate, formatTime, formatPrice } = useFormatters();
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
                setError(tc('sessionExpired'));
                return;
            }
            const data = await fetchMyOrders(jwt);
            setOrders(Array.isArray(data) ? data : []);
        } catch (err: unknown) {
            if (err instanceof ApiError && err.status === 401) {
                clearSessionCookie();
                setError(tc('sessionExpired'));
                return;
            }
            if (err instanceof ApiError && err.status === 403) {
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
                setRefundError(tr('error'));
            }
        } finally {
            setRefunding(false);
        }
    }, [refundOrderId, refundReason, tr]);

    function getRefundDisabledReason(order: BuyerOrder): string | null {
        if (new Date(order.event.startAt) <= new Date()) {
            return t('refundEventStarted');
        }
        const windowEnd = new Date(new Date(order.paidAt!).getTime() + REFUND_WINDOW_MS);
        if (new Date() >= windowEnd) {
            return t('refundWindowExpired');
        }
        return null;
    }

    function formatAmount(amount: number | null, currency: string): string {
        if (amount === null || amount === undefined) return t('free');
        return formatPrice(amount, currency);
    }

    const filteredOrders = orders.filter(
        (o) => activeTab === 'all' || o.status === activeTab,
    );

    return (
        <div className={styles.ordersPage}>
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
                    <button className={styles.retryBtn} onClick={loadOrders}>
                        {tc('tryAgain')}
                    </button>
                </div>
            )}

            {!loading && !error && filteredOrders.length > 0 && (
                <div className={styles.ordersList}>
                    {filteredOrders.map((order) => {
                        const statusKey = order.paymentStatus === 'refunded' ? 'refunded' : (order.paymentStatus === 'paid' ? 'paid' : order.status);
                        const isRefunded = !!order.refundedAt;
                        const showRefundBtn = canShowRefundButton(order);
                        const refundDisabledReason = showRefundBtn ? getRefundDisabledReason(order) : null;
                        const badgeVariant = isRefunded ? 'info' : (statusKey === 'paid' ? 'success' : (statusKey === 'pending' ? 'warning' : 'default'));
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
                                        <Badge variant={badgeVariant as 'success' | 'warning' | 'cancelled' | 'info' | 'default'}>
                                            {t(`status.${statusKey}`)}
                                        </Badge>
                                    </div>
                                </div>

                                <div className={styles.orderDetails}>
                                    <div className={styles.orderItems}>
                                        {order.items.map((item) => (
                                            <span key={item.id} className={styles.orderItem}>
                                                {item.ticketTypeName ?? t('ticket')}
                                                {item.seat && ` · ${item.seat}`}
                                            </span>
                                        ))}
                                    </div>
                                    <div className={styles.orderFooter}>
                                        <span className={styles.orderAmount}>
                                            {formatAmount(order.totalAmount, order.currency)}
                                        </span>
                                        <span className={styles.orderPayMethod}>
                                            {t(`paymentMethod.${order.paymentMethod}`)}
                                        </span>
                                        {showRefundBtn && (
                                            <button
                                                className={`${styles.refundBtn} ${refundDisabledReason ? styles.refundBtnDisabled : ''}`}
                                                onClick={() => !refundDisabledReason && openRefundModal(order.id)}
                                                disabled={!!refundDisabledReason}
                                                title={refundDisabledReason ?? t('refundBtnTitle')}
                                                id={`refund-order-${order.id}`}
                                            >
                                                {t('refundBtnLabel')}
                                            </button>
                                        )}
                                        <span className={styles.orderDate}>
                                            {formatDate(order.createdAt)}
                                        </span>
                                    </div>
                                </div>

                                {isRefunded && order.refundReason && (
                                    <div className={styles.refundNote}>
                                        {t('refundReason')} {order.refundReason}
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
                        {activeTab === 'all' ? t('empty') : t('emptyCategory')}
                    </h3>
                    <Link href="/" className={styles.emptyLink}>
                        {t('goToCatalog')}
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
                                <h3 className={styles.modalTitle}>{tr('success')}</h3>
                                <p className={styles.modalText}>
                                    {tr('successMessage')}
                                </p>
                                <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={closeRefundModal}
                                >
                                    {tr('close')}
                                </Button>
                            </>
                        ) : (
                            <>
                                <h3 className={styles.modalTitle}>{tr('title')}</h3>
                                <p className={styles.modalText}>
                                    {tr('confirm')}
                                </p>
                                <div className={styles.modalField}>
                                    <label className={styles.modalLabel} htmlFor="refund-reason">
                                        {tr('reason')}
                                    </label>
                                    <textarea
                                        id="refund-reason"
                                        className={styles.modalTextarea}
                                        value={refundReason}
                                        onChange={(e) => setRefundReason(e.target.value)}
                                        placeholder={tr('reasonPlaceholder')}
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
                                        {tr('cancel')}
                                    </Button>
                                    <Button
                                        variant="danger"
                                        size="sm"
                                        onClick={handleRefund}
                                        loading={refunding}
                                        id="confirm-refund"
                                    >
                                        {tr('submit')}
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
