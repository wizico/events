/* ========================================
   Shared API types
   Based on docs/04-api-reference.md
   ======================================== */

/* === Events === */

export type EventStatus = 'draft' | 'active' | 'completed' | 'cancelled';

export interface Event {
    id: string;
    title: string;
    venue: string;
    startAt: string;
    status: EventStatus;
    ticketsSold: number;
    ticketsUsed: number;
}

export interface EventDetail extends Event {
    description: string;
    endAt: string;
    gatePubkey: string;
    imageUrl?: string;
    thumbnailUrl?: string;
    ogImageUrl?: string;
    network?: string;
    venueId?: string;
}

export interface EventsResponse {
    events: Event[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
    };
}

/* === Ticket Types === */

export interface TicketType {
    id: string;
    eventId: string;
    name: string;
    description?: string;
    priceSol: number;
    priceFiat?: number;
    currency?: string;
    maxSupply: number;
    mintedCount: number;
    maxEntries?: number;
    transferable?: boolean;
    metadataUri?: string;
    createdAt?: string;
    zones?: { sectionId: string; rowFrom?: string; rowTo?: string; seatFrom?: number; seatTo?: number }[];
}

export interface TicketTypesResponse {
    data: TicketType[];
}

/* === Tickets === */

export type TicketStatus = 'active' | 'used' | 'revoked' | 'minting';

export interface Ticket {
    id: string;
    mintAddress: string;
    txSignature?: string;
    ownerWallet: string;
    status: TicketStatus;
    seat?: string;
    entryCount: number;
    maxEntries: number;
    createdAt: string;
}

/* === Scan Logs === */

export type ScanResult = 'valid' | 'used' | 'invalid';

export interface ScanLog {
    id: string;
    ticketId: string;
    result: ScanResult;
    gateId: string;
    scannerWallet?: string;
    scannedAt: string;
}

export interface ScanLogsResponse {
    data: ScanLog[];
    meta: {
        total: number;
        validCount: number;
        usedCount: number;
        invalidCount: number;
    };
}

/* === Live Dashboard === */

export interface ScanEvent {
    id: string;
    result: ScanResult;
    gateId: string;
    ticketType?: string;
    seat?: string;
    timestamp: string;
}

export interface LiveStats {
    totalEntered: number;
    totalTickets: number;
    flowPerMinute: number;
    rejected: number;
    byGate: Record<string, number>;
}

/* === Venues === */

export interface VenueSeat {
    label: string;
    x: number;
    y: number;
    priceOverride?: number;
    isDisabled?: boolean;
}

export interface VenueRow {
    label: string;
    seats: VenueSeat[];
    curve?: number;
    offsetX?: number;
    offsetY?: number;
}

export interface VenueSection {
    id: string;
    name: string;
    type: 'seated' | 'standing';
    color: string;
    ticketTypeId?: string;
    capacity?: number;
    rows: VenueRow[];
}

export interface VenueLayout {
    sections: VenueSection[];
}

export interface Venue {
    id: string;
    name: string;
    totalSeats: number;
    width: number;
    height: number;
    isTemplate: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface VenueDetail extends Venue {
    layout: VenueLayout;
    backgroundUrl?: string | null;
    organizerId: string;
}

/* === Orders === */

export type OrderStatus = 'pending' | 'completed' | 'cancelled' | 'expired';
export type PaymentStatus = 'pending' | 'paid' | 'refunded' | 'failed';

export interface AdminOrder {
    id: string;
    eventId: string;
    event: { id: string; title: string; slug: string | null } | null;
    buyerEmail: string | null;
    buyerPhone: string | null;
    quantity: number;
    itemsCount: number;
    totalAmount: number | null;
    currency: string;
    paymentMethod: string;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    lastPayment: { id: string; status: string; method: string; externalId: string | null } | null;
    createdAt: string;
}

export interface AdminOrdersResponse {
    data: AdminOrder[];
    total: number;
    page: number;
    limit: number;
}

export interface AdminOrderSummary {
    total: number;
    completed: number;
    pending: number;
    cancelled: number;
    expired: number;
    totalRevenue: number;
}

export interface OrderPayment {
    id: string;
    method: string;
    externalId: string | null;
    amount: number | null;
    currency: string | null;
    txSignature: string | null;
    amountSol: number | null;
    status: string;
    createdAt: string;
}

export interface OrderItemDetail {
    id: string;
    ticketTypeName: string | null;
    seat: string | null;
    priceFiat: number | null;
    ticketId: string | null;
    ticket: { id: string; mintAddress: string; status: string } | null;
}

export interface AdminOrderDetail {
    id: string;
    eventId: string;
    event: { id: string; title: string; slug: string | null; startAt: string; venue: string | null } | null;
    buyerEmail: string | null;
    buyerPhone: string | null;
    buyerWallet: string | null;
    quantity: number;
    priceFiat: number | null;
    priceSol: number | null;
    currency: string;
    serviceFee: number | null;
    paymentFee: number | null;
    totalAmount: number | null;
    paymentMethod: string;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    mintStatus: string;
    refundReason: string | null;
    refundedAt: string | null;
    createdAt: string;
    expiresAt: string | null;
    items: OrderItemDetail[];
    payments: OrderPayment[];
    ticketType: { id: string; name: string } | null;
}

/* === Settlements === */

export type SettlementStatus = 'pending' | 'approved' | 'paid' | 'failed';

export interface Settlement {
    id: string;
    organizerId: string;
    organizerName: string;
    eventId: string | null;
    eventTitle: string | null;
    grossAmount: number;
    platformFee: number;
    netAmount: number;
    currency: string;
    status: SettlementStatus;
    payoutMethod: string | null;
    payoutReference: string | null;
    note: string | null;
    periodStart: string | null;
    periodEnd: string | null;
    paidAt: string | null;
    createdAt: string;
}

export interface SettlementsResponse {
    data: Settlement[];
    total: number;
    page: number;
    limit: number;
}

export interface SettlementOrder {
    id: string;
    buyerEmail: string | null;
    quantity: number;
    totalAmount: number | null;
    serviceFee: number | null;
    status: string;
    createdAt: string;
}

export interface SettlementDetail extends Settlement {
    organizerName: string;
    eventStartAt: string | null;
    eventVenue: string | null;
    updatedAt: string;
    ordersTotal: number;
    orders: SettlementOrder[];
}

/* === Analytics === */

export interface SalesAnalytics {
    funnel: { pending: number; completed: number; cancelled: number; expired: number };
    dailySales: { date: string; orders: number; revenue: number }[];
    totals: { orders: number; revenue: number; ticketsSold: number };
    conversion: number;
    avgTicket: number;
    byTicketType: { id: string; name: string; sold: number; revenue: number }[];
    byPaymentMethod: { method: string; count: number; revenue: number }[];
}

export interface AttendanceAnalytics {
    heatmap: { bucket: number; timeLabel: string; count: number }[];
    byGate: { gateId: string; count: number }[];
    totalEntered: number;
    totalTickets: number;
    invalidScans: { reason: string; count: number }[];
}

export interface OrganizerSummary {
    totalEvents: number;
    totalTicketsSold: number;
    totalRevenue: number;
    totalAttendees: number;
    trending: {
        ordersChange: number;
        revenueChange: number;
    };
}

