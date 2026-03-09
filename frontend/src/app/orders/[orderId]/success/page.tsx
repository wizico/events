import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { fetchOrderForSuccess } from '@/lib/api';
import { formatDate, formatTime, formatPrice } from '@/lib/formatters';
import { IconCheck, IconCalendar, IconMapPin } from '@/components/icons';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
    params,
}: {
    params: Promise<{ orderId: string }>;
}): Promise<Metadata> {
    const { orderId } = await params;
    return {
        title: `Билет оплачен — ${orderId.slice(0, 8)}`,
        robots: { index: false, follow: false },
    };
}

export default async function SuccessPage({
    params,
}: {
    params: Promise<{ orderId: string }>;
}) {
    const { orderId } = await params;
    // FIX M4: Uses shared fetchOrderServer (includes UUID validation — m1)
    const order = await fetchOrderForSuccess(orderId);
    if (!order) notFound();

    // FIX m5: Only show success for truly completed orders (minted + paid)
    const isSuccess = order.status === 'completed'
        || (order.paymentStatus === 'paid' && order.mintStatus === 'minted');
    if (!isSuccess) {
        redirect(`/orders/${orderId}`);
    }

    return (
        <div className={styles.page}>
            <div className={styles.container}>
                {/* FIX m5: SVG icon instead of inline SVG */}
                <div className={styles.successIcon} id="success-icon">
                    <IconCheck size={48} />
                </div>

                <h1 className={styles.heading}>
                    {order.quantity > 1 ? `${order.quantity} билета оплачено!` : 'Билет оплачен!'}
                </h1>

                {/* Order details card */}
                <div className={styles.card}>
                    {order.event && (
                        <>
                            <h2 className={styles.eventTitle}>{order.event.title}</h2>
                            <div className={styles.meta}>
                                {order.event.startAt && (
                                    <div className={styles.metaItem}>
                                        <IconCalendar size={16} />
                                        <span>{formatDate(order.event.startAt)}, {formatTime(order.event.startAt)}</span>
                                    </div>
                                )}
                                {order.event.venueName && (
                                    <div className={styles.metaItem}>
                                        <IconMapPin size={16} />
                                        <span>{order.event.venueName}</span>
                                    </div>
                                )}
                            </div>
                        </>
                    )}

                    <div className={styles.detailGrid}>
                        {/* Multi-item: show each item's type + seat */}
                        {order.items && order.items.length > 0 ? (
                            order.items.map((item, idx) => (
                                <div className={styles.detail} key={item.id}>
                                    <span className={styles.detailLabel}>Билет {order.items.length > 1 ? idx + 1 : ''}</span>
                                    <span className={styles.detailValue}>
                                        {item.ticketTypeName ?? '—'}
                                        {item.seat ? ` · ${item.seat}` : ''}
                                    </span>
                                </div>
                            ))
                        ) : (
                            <>
                                <div className={styles.detail}>
                                    <span className={styles.detailLabel}>Тип</span>
                                    <span className={styles.detailValue}>{order.ticketType?.name ?? '—'}</span>
                                </div>
                                {order.seat && (
                                    <div className={styles.detail}>
                                        <span className={styles.detailLabel}>Место</span>
                                        <span className={styles.detailValue}>{order.seat}</span>
                                    </div>
                                )}
                            </>
                        )}
                        <div className={styles.detail}>
                            <span className={styles.detailLabel}>Количество</span>
                            <span className={styles.detailValue}>{order.quantity}</span>
                        </div>
                        <div className={styles.detail}>
                            <span className={styles.detailLabel}>Оплата</span>
                            <span className={styles.detailValue} style={{ textTransform: 'capitalize' }}>
                                {order.paymentMethod}
                            </span>
                        </div>
                    </div>

                    <div className={styles.totalRow}>
                        <span>Итого</span>
                        <span className={styles.totalAmount}>
                            {formatPrice(order.priceBreakdown.total, order.currency)}
                        </span>
                    </div>

                    {order.mintStatus === 'minted' && (
                        <div className={styles.nftBadge}>
                            <span className={styles.nftIcon}>◎</span>
                            {order.quantity > 1 ? `${order.quantity} цифровых билета создано` : 'Цифровой билет создан'}
                        </div>
                    )}
                </div>

                {/* CTA buttons */}
                <div className={styles.actions}>
                    {order.items && order.items.length > 1 ? (
                        <Link
                            href={
                                order.walletAuthToken
                                    ? `/my/tickets?token=${order.walletAuthToken}`
                                    : '/my/tickets'
                            }
                            className={styles.ctaPrimary}
                            id="open-ticket"
                        >
                            Мои билеты →
                        </Link>
                    ) : (
                        order.ticketId && (
                            <Link
                                href={
                                    order.walletAuthToken
                                        ? `/my/tickets/${order.ticketId}?token=${order.walletAuthToken}`
                                        : `/my/tickets/${order.ticketId}`
                                }
                                className={styles.ctaPrimary}
                                id="open-ticket"
                            >
                                Открыть мой билет →
                            </Link>
                        )
                    )}
                    <Link href="/" className={styles.ctaSecondary} id="back-to-catalog">
                        ← К афише
                    </Link>
                </div>
            </div>
        </div>
    );
}
