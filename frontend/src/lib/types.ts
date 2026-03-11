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
    /** Search highlight snippet (only present when search query is used) */
    highlight?: string;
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
    zones?: Array<{
        sectionId: string;
        rowFrom: string | null;
        rowTo: string | null;
        seatFrom: number | null;
        seatTo: number | null;
    }>;
}

/**
 * Public event detail (single event page).
 * Matches backend PublicEventDetailDto.
 */
export interface PublicEventDetailDto extends PublicEventDto {
    description: string | null;
    address: string | null;
    ogImageUrl: string | null;
    venueId: string | null;
    organizer: {
        displayName: string | null;
    };
    ticketTypes: PublicTicketTypeDto[];
}

// ─── VENUE / SEATMAP ────────────────────────────────────────

export type SeatStatus = 'available' | 'locked' | 'sold' | 'selected' | 'disabled';

export interface VenueSeatDto {
    id: string;      // UUID from venue_seats table
    label: string;
    x: number;
    y: number;
    priceOverride?: number;
    isDisabled?: boolean;
}

export interface VenueRowDto {
    label: string;
    seats: VenueSeatDto[];
    curve?: number;
}

export interface VenueSectionDto {
    id: string;
    name: string;
    type: 'seated' | 'standing';
    color: string;
    ticketTypeId?: string;
    capacity?: number;
    rows: VenueRowDto[];
}

export interface VenueLayoutDto {
    id: string;
    name: string;
    width: number;
    height: number;
    totalSeats: number;
    backgroundUrl?: string;
    sections: VenueSectionDto[];
}

export interface SeatAvailabilityDto {
    /** Map of venueSeatId → status */
    seats: Record<string, SeatStatus>;
    summary: { total: number; available: number; locked: number; sold: number };
}

export interface LockSeatResponse {
    locked: boolean;
    seatId: string;
    lockedUntil: string;
}

export interface UnlockSeatResponse {
    unlocked: boolean;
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

/** Price breakdown from backend */
export interface PriceBreakdown {
    ticketPrice: number;
    serviceFee: number;
    paymentFee: number;
    total: number;
}

/** Embedded event info in order response */
export interface OrderEventInfo {
    id: string;
    title: string;
    slug: string | null;
    imageUrl: string | null;
    startAt: string;
    venueName: string | null;
}

/** Embedded ticket type info in order response */
export interface OrderTicketTypeInfo {
    id: string;
    name: string;
}

/** Embedded order item info (multi-seat support) */
export interface OrderItemInfo {
    id: string;
    ticketTypeId: string;
    ticketTypeName: string | null;
    seat: string | null;
    seatId: string | null;
    ticketId: string | null;
    priceFiat: number | null;
}

/** Full order status returned by GET /orders/:orderId */
export interface OrderStatusDto {
    orderId: string;
    status: string;
    paymentStatus: string;
    mintStatus: string | null;
    expiresAt: string;
    paidAt?: string | null;
    refundReason?: string | null;
    refundedAt?: string | null;
    ticketTypeId: string;
    ticketId: string | null;
    quantity: number;
    seat: string | null;
    seatId: string | null;
    paymentMethod: string;
    priceSol: number | null;
    priceFiat: number | null;
    currency: string;
    priceBreakdown: PriceBreakdown;
    event: OrderEventInfo | null;
    ticketType: OrderTicketTypeInfo | null;
    items: OrderItemInfo[];
    /** Auth token for /my/ link (only present on completed orders) */
    walletAuthToken?: string | null;
}

/** Purchase response from POST /events/:eventId/purchase */
export interface PurchaseResponse {
    orderId: string;
    status: string;
    expiresAt: string;
    priceBreakdown: PriceBreakdown;
    paymentData: PaymentData | null;
}

/** Payload for POST /events/:eventId/purchase */
export interface CreatePurchasePayload {
    ticketTypeId?: string;
    quantity?: number;
    items?: Array<{ ticketTypeId: string; seatId?: string }>;
    paymentMethod: 'kaspi' | 'stripe' | 'sol' | 'cloudpayments';
    seat?: string;
    seatId?: string;
    buyerWallet?: string;
    buyerEmail?: string;
    buyerPhone?: string;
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

// ─── WALLET / PERSONAL CABINET ──────────────────────────────

/** Response from POST /auth/token-login */
export interface TokenLoginResponse {
    accessToken: string;
    expiresIn: number;
    ticketId: string;
    wallet: string;
}

/** Ticket detail from GET /wallet/ticket */
export interface WalletTicket {
    id: string;
    mintAddress: string;
    ownerWallet: string;
    status: 'active' | 'used' | 'revoked' | 'expired';
    seat: string | null;
    entryCount: number;
    createdAt: string;
    updatedAt: string;
    event: {
        id: string;
        title: string;
        venue: string;
        startAt: string;
        endAt: string | null;
        status: string;
        imageUrl: string | null;
    };
    ticketType: {
        id: string;
        name: string;
        description: string | null;
        maxEntries: number;
        transferable: boolean;
        priceSol: number | null;
        priceFiat: number | null;
        currency: string;
    };
}

/** QR data from GET /wallet/ticket/qr */
export interface WalletTicketQr {
    qrPayload: string;
    expiresAt: string;
    refreshAfter: string;
}
