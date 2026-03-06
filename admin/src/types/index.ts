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
