import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fetchOrderServer } from '@/lib/api';
import { OrderStatusPoller } from '@/components/orders/OrderStatusPoller';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
    params,
}: {
    params: Promise<{ orderId: string }>;
}): Promise<Metadata> {
    const { orderId } = await params;
    return {
        title: `Заказ ${orderId.slice(0, 8)} — SolanaTickets`,
        robots: { index: false, follow: false },
    };
}

export default async function OrderStatusPage({
    params,
}: {
    params: Promise<{ orderId: string }>;
}) {
    const { orderId } = await params;
    // FIX M4: Uses shared fetchOrderServer (includes UUID validation — m1)
    const order = await fetchOrderServer(orderId);
    if (!order) notFound();

    return <OrderStatusPoller initialOrder={order} />;
}
