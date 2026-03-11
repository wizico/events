import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { fetchOrderForSuccess } from '@/lib/api';
import { formatDate, formatTime, formatPrice } from '@/lib/formatters';
import type { Locale } from '@/i18n/routing';
import { IconCheck, IconCalendar, IconMapPin } from '@/components/icons';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
    params,
}: {
    params: Promise<{ orderId: string; locale: string }>;
}): Promise<Metadata> {
    const { orderId, locale } = await params;
    const t = await getTranslations({ locale, namespace: 'orders.success' });
    return {
        title: `${t('title')} — ${orderId.slice(0, 8)}`,
        robots: { index: false, follow: false },
    };
}

export default async function SuccessPage({
    params,
}: {
    params: Promise<{ orderId: string; locale: string }>;
}) {
    const { orderId, locale } = await params;
    setRequestLocale(locale as Locale);

    const t = await getTranslations({ locale, namespace: 'orders.success' });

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
                    {order.quantity > 1 ? t('titlePlural', { count: order.quantity }) : t('title')}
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
                                        <span>{formatDate(order.event.startAt, locale)}, {formatTime(order.event.startAt, locale)}</span>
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
                                    <span className={styles.detailLabel}>{t('ticket')} {order.items.length > 1 ? idx + 1 : ''}</span>
                                    <span className={styles.detailValue}>
                                        {item.ticketTypeName ?? '—'}
                                        {item.seat ? ` · ${item.seat}` : ''}
                                    </span>
                                </div>
                            ))
                        ) : (
                            <>
                                <div className={styles.detail}>
                                    <span className={styles.detailLabel}>{t('ticketType')}</span>
                                    <span className={styles.detailValue}>{order.ticketType?.name ?? '—'}</span>
                                </div>
                                {order.seat && (
                                    <div className={styles.detail}>
                                        <span className={styles.detailLabel}>{t('seat')}</span>
                                        <span className={styles.detailValue}>{order.seat}</span>
                                    </div>
                                )}
                            </>
                        )}
                        <div className={styles.detail}>
                            <span className={styles.detailLabel}>{t('quantity')}</span>
                            <span className={styles.detailValue}>{order.quantity}</span>
                        </div>
                        <div className={styles.detail}>
                            <span className={styles.detailLabel}>{t('payment')}</span>
                            <span className={styles.detailValue} style={{ textTransform: 'capitalize' }}>
                                {order.paymentMethod}
                            </span>
                        </div>
                    </div>

                    <div className={styles.totalRow}>
                        <span>{t('total')}</span>
                        <span className={styles.totalAmount}>
                            {formatPrice(order.priceBreakdown.total, order.currency, locale)}
                        </span>
                    </div>

                    {order.mintStatus === 'minted' && (
                        <div className={styles.nftBadge}>
                            <span className={styles.nftIcon}>◎</span>
                            {order.quantity > 1 ? t('nftCreatedPlural', { count: order.quantity }) : t('nftCreated')}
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
                            {t('myTickets')}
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
                                {t('openTicket')}
                            </Link>
                        )
                    )}
                    <Link href="/" className={styles.ctaSecondary} id="back-to-catalog">
                        {t('backToCatalog')}
                    </Link>
                </div>
            </div>
        </div>
    );
}
