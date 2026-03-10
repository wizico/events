/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Analytics helper — fires events via GTM dataLayer only.
 * GA4 should be configured as a tag inside GTM.
 * Safe to call even if GTM hasn't loaded yet.
 */

declare global {
    interface Window {
        dataLayer?: Record<string, any>[];
    }
}

/** Push to GTM dataLayer */
export function pushDataLayer(data: Record<string, any>) {
    if (typeof globalThis.window !== 'undefined') {
        globalThis.window.dataLayer = globalThis.window.dataLayer || [];
        globalThis.window.dataLayer.push(data);
    }
}

/** Track add_to_cart via GTM */
export function trackAddToCart(params: {
    eventId: string;
    ticketTypeId: string;
    ticketName: string;
    price: number;
    currency?: string;
    quantity: number;
}) {
    pushDataLayer({
        event: 'add_to_cart',
        ecommerce: {
            currency: params.currency || 'KZT',
            value: params.price * params.quantity,
            items: [
                {
                    item_id: params.ticketTypeId,
                    item_name: params.ticketName,
                    price: params.price,
                    currency: params.currency || 'KZT',
                    quantity: params.quantity,
                },
            ],
        },
    });
}

/** Track purchase via GTM */
export function trackPurchase(params: {
    orderId: string;
    total: number;
    currency?: string;
    ticketTypeId: string;
    ticketName: string;
    price: number;
    quantity: number;
}) {
    pushDataLayer({
        event: 'purchase',
        ecommerce: {
            transaction_id: params.orderId,
            value: params.total,
            currency: params.currency || 'KZT',
            items: [
                {
                    item_id: params.ticketTypeId,
                    item_name: params.ticketName,
                    price: params.price,
                    currency: params.currency || 'KZT',
                    quantity: params.quantity,
                },
            ],
        },
    });
}
