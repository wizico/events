/**
 * TypeScript interfaces matching the ACTUAL backend DTOs.
 * Source: backend/src/modules/events/dto/public-event.dto.ts
 */

/** Event category type */
export type EventCategory =
    | 'concerts'
    | 'sports'
    | 'exhibitions'
    | 'education'
    | 'theater'
    | 'other';

/**
 * Public event for catalog list.
 * Matches backend PublicEventDto.
 */
export interface PublicEventDto {
    id: string;
    title: string;
    slug: string | null;
    category: string | null;
    city: string | null;
    thumbnailUrl: string | null;
    imageUrl: string | null;
    startAt: string; // ISO 8601
    endAt: string | null;
    venueName: string | null;
    minPrice: number | null;
    totalTickets: number;
    soldTickets: number;
}

/**
 * Public ticket type.
 * Matches backend PublicTicketTypeDto.
 */
export interface PublicTicketTypeDto {
    id: string;
    name: string;
    description: string | null;
    priceFiat: number | null;
    priceSol: number | null;
    currency: string;
    maxSupply: number | null;
    mintedCount: number;
    available: number | null;
    transferable: boolean;
}

/**
 * Public event detail (single event page).
 * Matches backend PublicEventDetailDto.
 */
export interface PublicEventDetailDto extends PublicEventDto {
    description: string | null;
    address: string | null;
    ogImageUrl: string | null;
    organizer: {
        displayName: string | null;
    };
    ticketTypes: PublicTicketTypeDto[];
}

/** Purchase order */
export interface PurchaseOrder {
    orderId: string;
    status:
    | 'pending'
    | 'processing'
    | 'paid'
    | 'minting'
    | 'completed'
    | 'expired'
    | 'cancelled'
    | 'failed';
    paymentStatus: string;
    mintStatus: string;
    expiresAt: string;
    payment: PaymentData;
    seatId?: string;
    seatLabel?: string;
}

/** Payment data — varies by method */
export type PaymentData =
    | {
        method: 'kaspi';
        kaspiQrUrl: string;
        kaspiQrImage: string;
        amount: number;
        currency: string;
    }
    | { method: 'stripe'; clientSecret: string; publishableKey: string }
    | {
        method: 'sol';
        recipientWallet: string;
        amountSol: number;
        memo: string;
    }
    | {
        method: 'cloudpayments';
        transactionId: string;
        redirectUrl: string;
    };

/** Resale listing */
export interface Listing {
    id: string;
    ticket: {
        type: string;
        seat?: string;
    };
    priceSol: number | null;
    priceFiat: number | null;
    currency: string;
    expiresAt: string;
}

/** Paginated API response */
export interface PaginatedResponse<T> {
    data: T[];
    total: number;
    page: number;
    limit: number;
}
