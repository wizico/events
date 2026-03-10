'use client';

import React, { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import useSWR from 'swr';
import { fetcher, api } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import type { SettlementDetail, SettlementStatus } from '@/types';
import styles from '../page.module.css';

const STATUS_LABELS: Record<SettlementStatus, string> = {
    pending: 'Ожидает одобрения',
    approved: 'Одобрен',
    paid: 'Оплачен',
    failed: 'Ошибка',
};

function formatDate(iso: string | null) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

function formatAmount(amount: number, currency: string) {
    return `${amount.toLocaleString('ru-RU')} ${currency}`;
}

export default function SettlementDetailPage() {
    const params = useParams();
    const id = params.id as string;

    const { data, error, isLoading, mutate } = useSWR<SettlementDetail>(
        `/admin/settlements/${id}`,
        fetcher,
    );

    const [actionLoading, setActionLoading] = useState<string | null>(null);

    // F1: Modal states — proper modals instead of prompt/confirm
    const [showPayModal, setShowPayModal] = useState(false);
    const [showFailModal, setShowFailModal] = useState(false);
    const [showConfirmModal, setShowConfirmModal] = useState<string | null>(null); // 'approve' | 'retry'
    const [payoutReference, setPayoutReference] = useState('');
    const [failReason, setFailReason] = useState('');

    // F2: Lock body scroll when any modal is open
    const anyModalOpen = showPayModal || showFailModal || showConfirmModal !== null;
    useEffect(() => {
        if (anyModalOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => { document.body.style.overflow = ''; };
    }, [anyModalOpen]);

    const executeAction = useCallback(
        async (action: string, body?: Record<string, unknown>) => {
            setActionLoading(action);
            try {
                await api.post(`/admin/settlements/${id}/${action}`, body);
                await mutate();
                setShowPayModal(false);
                setShowFailModal(false);
                setShowConfirmModal(null);
                setPayoutReference('');
                setFailReason('');
            } catch (err: unknown) {
                const msg =
                    err instanceof Error ? err.message : 'Не удалось выполнить действие';
                alert(msg);
            } finally {
                setActionLoading(null);
            }
        },
        [id, mutate],
    );

    if (isLoading) return <SkeletonDetail />;
    if (error) return <ErrorState message="Ошибка загрузки выплаты" onRetry={() => mutate()} />;
    if (!data) return null;

    const s = data;

    return (
        <div className={styles.page}>
            {/* F2: Proper Next.js Link */}
            <Link href="/settlements" className={styles.backLink}>
                ← Назад к выплатам
            </Link>

            <div className={styles.detailHeader}>
                <h1>Выплата #{s.id.slice(0, 8)}</h1>
                <Badge variant={s.status} />
            </div>

            {/* ─── Info Cards ─── */}
            <div className={styles.detailGrid}>
                {/* Left: settlement info */}
                <div className={styles.infoCard}>
                    <div className={styles.infoRow}>
                        <span className={styles.infoLabel}>Организатор</span>
                        <span className={styles.infoValue}>{s.organizerName}</span>
                    </div>
                    <div className={styles.infoRow}>
                        <span className={styles.infoLabel}>Мероприятие</span>
                        <span className={styles.infoValue}>{s.eventTitle ?? '—'}</span>
                    </div>
                    <div className={styles.infoRow}>
                        <span className={styles.infoLabel}>Дата ивента</span>
                        <span className={styles.infoValue}>{formatDate(s.eventStartAt)}</span>
                    </div>
                    <div className={styles.infoRow}>
                        <span className={styles.infoLabel}>Площадка</span>
                        <span className={styles.infoValue}>{s.eventVenue ?? '—'}</span>
                    </div>
                    <div className={styles.infoRow}>
                        <span className={styles.infoLabel}>Период</span>
                        <span className={styles.infoValue}>
                            {formatDate(s.periodStart)} — {formatDate(s.periodEnd)}
                        </span>
                    </div>
                    <div className={styles.infoRow}>
                        <span className={styles.infoLabel}>Статус</span>
                        <span className={styles.infoValue}>
                            {STATUS_LABELS[s.status] ?? s.status}
                        </span>
                    </div>
                    {s.payoutReference && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Референс оплаты</span>
                            <span className={styles.infoValue}>{s.payoutReference}</span>
                        </div>
                    )}
                    {s.paidAt && (
                        <div className={styles.infoRow}>
                            <span className={styles.infoLabel}>Дата оплаты</span>
                            <span className={styles.infoValue}>{formatDate(s.paidAt)}</span>
                        </div>
                    )}
                </div>

                {/* Right: amounts */}
                <div className={styles.infoCard}>
                    <div className={styles.infoRow}>
                        <span className={styles.infoLabel}>Gross (общая сумма)</span>
                        <span className={styles.infoValue}>
                            {formatAmount(s.grossAmount, s.currency)}
                        </span>
                    </div>
                    <div className={styles.infoRow}>
                        <span className={styles.infoLabel}>Комиссия платформы</span>
                        <span className={`${styles.infoValue} ${styles.fee}`}>
                            −{formatAmount(s.platformFee, s.currency)}
                        </span>
                    </div>
                    <hr className={styles.divider} />
                    <div className={styles.infoRow}>
                        <span className={styles.infoLabel}>К выплате (net)</span>
                        <span className={styles.amountLg}>
                            {formatAmount(s.netAmount, s.currency)}
                        </span>
                    </div>
                </div>
            </div>

            {/* Note */}
            {s.note && (
                <div className={styles.noteBlock}>
                    {s.note}
                </div>
            )}

            {/* Action Buttons — F1: proper modals for all actions */}
            <div className={styles.actions}>
                {s.status === 'pending' && (
                    <button
                        className={styles.btnPrimary}
                        disabled={actionLoading !== null}
                        onClick={() => setShowConfirmModal('approve')}
                    >
                        ✓ Одобрить
                    </button>
                )}

                {s.status === 'approved' && (
                    <button
                        className={styles.btnPrimary}
                        disabled={actionLoading !== null}
                        onClick={() => setShowPayModal(true)}
                    >
                        💰 Отметить оплаченным
                    </button>
                )}

                {s.status !== 'paid' && s.status !== 'failed' && (
                    <button
                        className={styles.btnDanger}
                        disabled={actionLoading !== null}
                        onClick={() => setShowFailModal(true)}
                    >
                        ✗ Ошибка
                    </button>
                )}

                {s.status === 'failed' && (
                    <button
                        className={styles.btnSecondary}
                        disabled={actionLoading !== null}
                        onClick={() => setShowConfirmModal('retry')}
                    >
                        ↻ Повторить
                    </button>
                )}
            </div>

            {/* ─── F1: Confirm Modal (approve / retry) ─── */}
            {showConfirmModal && (
                <div className={styles.overlay} role="dialog" tabIndex={-1} onClick={() => setShowConfirmModal(null)} onKeyDown={(e) => { if (e.key === 'Escape') setShowConfirmModal(null); }}>
                    <div className={styles.infoCard + ' ' + styles.modal} role="document" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <h3>
                            {showConfirmModal === 'approve' ? 'Одобрить выплату?' : 'Повторить выплату?'}
                        </h3>
                        <p className={styles.modalText}>
                            {showConfirmModal === 'approve'
                                ? `Выплата ${formatAmount(s.netAmount, s.currency)} для организатора ${s.organizerName} будет одобрена.`
                                : `Выплата будет возвращена в статус «ожидает» для повторной обработки.`}
                        </p>
                        <div className={styles.actions}>
                            <button
                                className={styles.btnPrimary}
                                disabled={actionLoading !== null}
                                onClick={() => executeAction(showConfirmModal)}
                            >
                                {actionLoading ? '...' : 'Подтвердить'}
                            </button>
                            <button
                                className={styles.btnSecondary}
                                onClick={() => setShowConfirmModal(null)}
                            >
                                Отмена
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ─── F1: Pay Modal ─── */}
            {showPayModal && (
                <div className={styles.overlay} role="dialog" tabIndex={-1} onClick={() => setShowPayModal(false)} onKeyDown={(e) => { if (e.key === 'Escape') setShowPayModal(false); }}>
                    <div className={styles.infoCard + ' ' + styles.modal} role="document" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <h3>Отметить оплаченным</h3>
                        <p className={styles.modalText}>
                            Введите референс перевода (ID транзакции, номер квитанции и т.д.):
                        </p>
                        <input
                            className={styles.modalInput}
                            type="text"
                            placeholder="Например: TXN-2026-03-10-001"
                            value={payoutReference}
                            onChange={(e) => setPayoutReference(e.target.value)}
                            autoFocus
                        />
                        <div className={styles.actions}>
                            <button
                                className={styles.btnPrimary}
                                disabled={!payoutReference.trim() || actionLoading !== null}
                                onClick={() =>
                                    executeAction('pay', { payoutReference: payoutReference.trim() })
                                }
                            >
                                {actionLoading === 'pay' ? 'Сохранение...' : 'Подтвердить оплату'}
                            </button>
                            <button
                                className={styles.btnSecondary}
                                onClick={() => setShowPayModal(false)}
                            >
                                Отмена
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ─── F1: Fail Modal ─── */}
            {showFailModal && (
                <div className={styles.overlay} role="dialog" tabIndex={-1} onClick={() => setShowFailModal(false)} onKeyDown={(e) => { if (e.key === 'Escape') setShowFailModal(false); }}>
                    <div className={styles.infoCard + ' ' + styles.modal} role="document" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <h3>Отметить как ошибку</h3>
                        <p className={styles.modalText}>
                            Укажите причину ошибки выплаты:
                        </p>
                        <textarea
                            className={styles.modalInput}
                            rows={3}
                            placeholder="Причина отказа / ошибки..."
                            value={failReason}
                            onChange={(e) => setFailReason(e.target.value)}
                            autoFocus
                        />
                        <div className={styles.actions}>
                            <button
                                className={styles.btnDanger}
                                disabled={!failReason.trim() || actionLoading !== null}
                                onClick={() =>
                                    executeAction('fail', { reason: failReason.trim() })
                                }
                            >
                                {actionLoading === 'fail' ? '...' : 'Подтвердить ошибку'}
                            </button>
                            <button
                                className={styles.btnSecondary}
                                onClick={() => setShowFailModal(false)}
                            >
                                Отмена
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Order Breakdown — F3: show ordersTotal and limited list */}
            <h2>Заказы ({s.ordersTotal})</h2>

            {s.orders.length > 0 ? (
                <>
                    <div className={styles.tableWrap}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Покупатель</th>
                                    <th>Кол-во</th>
                                    <th>Сумма</th>
                                    <th>Комиссия</th>
                                    <th>Дата</th>
                                </tr>
                            </thead>
                            <tbody>
                                {s.orders.map((o) => (
                                    <tr key={o.id}>
                                        <td>{o.id.slice(0, 8)}</td>
                                        <td>{o.buyerEmail ?? '—'}</td>
                                        <td>{o.quantity}</td>
                                        <td>
                                            {o.totalAmount === null
                                                ? '—'
                                                : formatAmount(o.totalAmount, s.currency)}
                                        </td>
                                        <td>
                                            {o.serviceFee === null
                                                ? '—'
                                                : formatAmount(o.serviceFee, s.currency)}
                                        </td>
                                        <td>{formatDate(o.createdAt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {s.ordersTotal > s.orders.length && (
                        <p className={styles.moreOrders}>
                            Показано {s.orders.length} из {s.ordersTotal} заказов
                        </p>
                    )}
                </>
            ) : (
                <p className={styles.emptyOrders}>
                    Нет заказов для этой выплаты
                </p>
            )}
        </div>
    );
}
