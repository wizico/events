'use client';

import React, { useState, use } from 'react';
import Link from 'next/link';
import useSWR, { useSWRConfig } from 'swr';
import { fetcher, api } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import type { AdminOrderDetail, OrderStatus, PaymentStatus } from '@/types';
import styles from './page.module.css';

function formatDate(iso: string | null) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function formatAmount(amount: number | null, currency: string) {
    if (amount === null) return '—';
    return `${amount.toLocaleString('ru-RU')} ${currency}`;
}

export default function OrderDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const { mutate: globalMutate } = useSWRConfig();
    const { data: order, error, mutate } = useSWR<AdminOrderDetail>(
        `/order/admin/${id}`,
        fetcher,
    );
    const { toast } = useToast();
    const [showRefund, setShowRefund] = useState(false);
    const [refundReason, setRefundReason] = useState('');
    const [refundLoading, setRefundLoading] = useState(false);
    const [retryLoading, setRetryLoading] = useState(false);

    const handleRefund = async () => {
        setRefundLoading(true);
        try {
            await api.post(`/admin/orders/${id}/refund`, {
                reason: refundReason || undefined,
            });
            toast('success', 'Возврат выполнен');
            setShowRefund(false);
            setRefundReason('');
            // R3: Optimistic UI — mutate both detail and list
            mutate();
            globalMutate((key: string) =>
                typeof key === 'string' && key.startsWith('/order/admin'),
            );
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка';
            toast('error', 'Ошибка возврата', message);
        } finally {
            setRefundLoading(false);
        }
    };

    /* Loading */
    if (!order && !error) {
        return (
            <div className={styles.page}>
                <SkeletonDetail />
            </div>
        );
    }

    /* Error */
    if (error) {
        return (
            <div className={styles.page}>
                <Link href="/orders" className={styles.backLink}>← Заказы</Link>
                <ErrorState
                    message="Ошибка загрузки заказа"
                    onRetry={() => mutate()}
                />
            </div>
        );
    }

    if (!order) return null;

    const canRefund = order.status === 'completed' && order.paymentStatus === 'paid';
    const canRetryMint = order.paymentStatus === 'paid'
        && (order.mintStatus === 'failed' || order.mintStatus === 'pending');

    const handleRetryMint = async () => {
        setRetryLoading(true);
        try {
            await api.post(`/order/admin/${id}/retry-mint`);
            toast('success', 'Минт поставлен в очередь');
            mutate();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка';
            toast('error', 'Ошибка повтора минта', message);
        } finally {
            setRetryLoading(false);
        }
    };

    return (
        <div className={styles.page}>
            {/* Back */}
            <Link href="/orders" className={styles.backLink}>
                ← Заказы
            </Link>

            {/* Header */}
            <div className={styles.orderHeader}>
                <div>
                    <h1 className={styles.orderTitle}>
                        Заказ
                        <Badge variant={order.status as OrderStatus} />
                    </h1>
                    <div className={styles.orderMeta}>
                        <span className={styles.mono}>{order.id}</span>
                        <span>{formatDate(order.createdAt)}</span>
                    </div>
                </div>
                <div className={styles.actions}>
                    {canRetryMint && (
                        <Button
                            variant="secondary"
                            onClick={handleRetryMint}
                            loading={retryLoading}
                        >
                            Повторить минт
                        </Button>
                    )}
                    {canRefund && (
                        <Button variant="danger" onClick={() => setShowRefund(true)}>
                            Возврат
                        </Button>
                    )}
                </div>
            </div>

            {/* Order Info */}
            <Card>
                <div className={styles.infoGrid}>
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Мероприятие</span>
                        <span className={styles.infoValue}>
                            {order.event ? (
                                <Link href={`/events/${order.event.id}`} className={styles.eventLink}>
                                    {order.event.title}
                                </Link>
                            ) : '—'}
                        </span>
                    </div>
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Покупатель</span>
                        <span className={styles.infoValue}>
                            {order.buyerEmail ?? '—'}
                        </span>
                    </div>
                    {order.buyerPhone && (
                        <div className={styles.infoItem}>
                            <span className={styles.infoLabel}>Телефон</span>
                            <span className={styles.infoValue}>{order.buyerPhone}</span>
                        </div>
                    )}
                    {order.buyerWallet && (
                        <div className={styles.infoItem}>
                            <span className={styles.infoLabel}>Кошелёк</span>
                            <span className={`${styles.infoValue} ${styles.infoMono}`}>
                                {order.buyerWallet}
                            </span>
                        </div>
                    )}
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Метод оплаты</span>
                        <span className={styles.infoValue} style={{ textTransform: 'capitalize' }}>
                            {order.paymentMethod}
                        </span>
                    </div>
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Статус оплаты</span>
                        <Badge variant={order.paymentStatus as PaymentStatus} />
                    </div>
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Сумма</span>
                        <span className={styles.infoValue}>
                            {formatAmount(order.totalAmount, order.currency)}
                        </span>
                    </div>
                    {order.serviceFee !== null && order.serviceFee > 0 && (
                        <div className={styles.infoItem}>
                            <span className={styles.infoLabel}>Сервисный сбор</span>
                            <span className={styles.infoValue}>
                                {formatAmount(order.serviceFee, order.currency)}
                            </span>
                        </div>
                    )}
                    {order.paymentFee !== null && order.paymentFee > 0 && (
                        <div className={styles.infoItem}>
                            <span className={styles.infoLabel}>Комиссия</span>
                            <span className={styles.infoValue}>
                                {formatAmount(order.paymentFee, order.currency)}
                            </span>
                        </div>
                    )}
                    <div className={styles.infoItem}>
                        <span className={styles.infoLabel}>Количество</span>
                        <span className={styles.infoValue}>{order.quantity}</span>
                    </div>
                </div>
            </Card>

            {/* Refund Info */}
            {order.refundedAt && (
                <div className={styles.refundInfo}>
                    <span className={styles.refundLabel}>Возврат выполнен</span>
                    <span className={styles.refundValue}>
                        Дата: {formatDate(order.refundedAt)}
                    </span>
                    {order.refundReason && (
                        <span className={styles.refundValue}>
                            Причина: {order.refundReason}
                        </span>
                    )}
                </div>
            )}

            {/* Items */}
            {order.items.length > 0 && (
                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>Позиции</h2>
                    <div className={styles.tableWrap}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th>Тип билета</th>
                                    <th>Место</th>
                                    <th>Цена</th>
                                    <th>Билет</th>
                                </tr>
                            </thead>
                            <tbody>
                                {order.items.map((item) => (
                                    <tr key={item.id}>
                                        <td>{item.ticketTypeName ?? '—'}</td>
                                        <td>{item.seat ?? '—'}</td>
                                        <td>{formatAmount(item.priceFiat, order.currency)}</td>
                                        <td>
                                            {item.ticket ? (
                                                <div>
                                                    <Badge variant={item.ticket.status as 'active' | 'used' | 'revoked'} />
                                                    <span className={styles.mono} style={{ marginLeft: 8 }}>
                                                        {item.ticket.mintAddress.slice(0, 8)}…
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className={styles.mono}>—</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Payments */}
            {order.payments.length > 0 && (
                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>История платежей</h2>
                    <div className={styles.tableWrap}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th>Метод</th>
                                    <th>External ID</th>
                                    <th>Сумма</th>
                                    <th>Статус</th>
                                    <th>Дата</th>
                                </tr>
                            </thead>
                            <tbody>
                                {order.payments.map((p) => (
                                    <tr key={p.id}>
                                        <td style={{ textTransform: 'capitalize' }}>{p.method}</td>
                                        <td>
                                            <span className={styles.mono}>
                                                {p.externalId ?? p.txSignature ?? '—'}
                                            </span>
                                        </td>
                                        <td>
                                            {p.amountSol
                                                ? `${p.amountSol} SOL`
                                                : formatAmount(p.amount, p.currency ?? order.currency)
                                            }
                                        </td>
                                        <td>
                                            <Badge variant={p.status as PaymentStatus} />
                                        </td>
                                        <td>{formatDate(p.createdAt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Refund Modal */}
            <Modal
                open={showRefund}
                onClose={() => setShowRefund(false)}
                title="Оформить возврат?"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setShowRefund(false)}>
                            Отмена
                        </Button>
                        <Button
                            variant="danger"
                            onClick={handleRefund}
                            loading={refundLoading}
                        >
                            Подтвердить возврат
                        </Button>
                    </>
                }
            >
                <div className={styles.refundForm}>
                    <p>Средства будут возвращены покупателю, билеты отозваны.</p>
                    <textarea
                        className={styles.refundTextarea}
                        placeholder="Причина возврата (необязательно)"
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                    />
                </div>
            </Modal>
        </div>
    );
}
