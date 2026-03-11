import { API_URL } from './config';
import type {
    PublicEventDto,
    PublicEventDetailDto,
    PaginatedResponse,
    CreatePurchasePayload,
    PurchaseResponse,
    OrderStatusDto,
    TokenLoginResponse,
    WalletTicket,
    WalletTicketQr,
} from './types';

/** Default fetch timeout (ms) */
const FETCH_TIMEOUT = 5_000;

/** Custom API error with status code */
export class ApiError extends Error {
    constructor(
        public status: number,
        message: string,
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

// m2: Use proper Next.js fetch config type instead of `as RequestInit`
interface NextFetchOptions extends RequestInit {
    next?: { revalidate?: number | false; tags?: string[] };
}

/** Locale → Accept-Language mapping */
const LOCALE_LANG_MAP: Record<string, string> = {
    ru: 'ru',
    kz: 'kz',
    en: 'en',
};

/** Generic fetch wrapper with error handling and timeout (M2, M9) */
async function apiFetch<T>(
    path: string,
    options?: NextFetchOptions,
    locale?: string,
): Promise<T> {
    const url = `${API_URL}${path}`;
    const headers: Record<string, string> = {};
    if (locale) {
        headers['Accept-Language'] = LOCALE_LANG_MAP[locale] ?? 'ru';
    }
    const res = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        ...options,
        headers: {
            ...headers,
            ...(options?.headers as Record<string, string> | undefined),
        },
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    return res.json();
}

/** Backend paginated envelope */
interface BackendPaginatedEnvelope<T> {
    data: {
        items: T[];
        total: number;
        page: number;
        totalPages: number;
    };
}

/** Fetch params for events */
interface FetchEventsParams {
    status?: string;
    city?: string;
    category?: string;
    search?: string;
    page?: number;
    limit?: number;
}

/** Build URLSearchParams from event fetch params */
function buildEventSearchParams(params?: FetchEventsParams): string {
    const searchParams = new URLSearchParams();
    if (params?.status) searchParams.set('status', params.status);
    if (params?.city) searchParams.set('city', params.city);
    if (params?.category) searchParams.set('category', params.category);
    if (params?.search) searchParams.set('search', params.search);
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.limit) searchParams.set('limit', String(params.limit));
    return searchParams.toString();
}

/** Fetch paginated list of public events — server side with ISR */
export async function fetchEvents(
    params?: FetchEventsParams,
    locale?: string,
): Promise<PaginatedResponse<PublicEventDto>> {
    const qs = buildEventSearchParams(params);
    const res = await apiFetch<BackendPaginatedEnvelope<PublicEventDto>>(
        `/events/public${qs ? `?${qs}` : ''}`,
        { next: { revalidate: 60 } },
        locale,
    );

    return {
        data: res.data.items,
        total: res.data.total,
        page: res.data.page,
        limit: params?.limit ?? 12,
    };
}

// M2: Client-safe fetch function for LoadMoreButton (no `next:` caching directives)
export async function fetchEventsClient(
    params?: FetchEventsParams,
): Promise<PaginatedResponse<PublicEventDto>> {
    const qs = buildEventSearchParams(params);

    const url = `${API_URL}/events/public${qs ? `?${qs}` : ''}`;
    const res = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
    });

    if (!res.ok) {
        throw new ApiError(res.status, 'Failed to load events');
    }

    const envelope: BackendPaginatedEnvelope<PublicEventDto> = await res.json();

    return {
        data: envelope.data.items,
        total: envelope.data.total,
        page: envelope.data.page,
        limit: params?.limit ?? 12,
    };
}

/** Fetch single event by slug */
export async function fetchEventBySlug(
    slug: string,
    locale?: string,
): Promise<PublicEventDetailDto> {
    const res = await apiFetch<{ data: PublicEventDetailDto }>(
        `/events/public/${slug}`,
        { cache: 'no-store' },
        locale,
    );
    return res.data;
}

/** Fetch featured events */
export async function fetchFeaturedEvents(locale?: string): Promise<PublicEventDto[]> {
    const res = await apiFetch<{ data: PublicEventDto[] | null }>(
        '/events/public/featured',
        { next: { revalidate: 60 } },
        locale,
    );
    // m3: Guard against non-array response
    return Array.isArray(res.data) ? res.data : [];
}

// ─── VENUE / SEATMAP API (client-side) ───────────────────────

import type {
    VenueLayoutDto,
    SeatAvailabilityDto,
    LockSeatResponse,
    UnlockSeatResponse,
} from './types';

/** GET /venues/:venueId/layout — public venue layout */
export async function fetchVenueLayout(venueId: string): Promise<VenueLayoutDto> {
    const raw: unknown = await apiFetch<unknown>(
        `/venues/${venueId}/layout`,
        { cache: 'no-store' },
    );
    // Backend may wrap in { data: ... } envelope
    const res = raw as Record<string, unknown>;
    if (res.data && typeof res.data === 'object' && 'sections' in (res.data as object)) {
        return res.data as VenueLayoutDto;
    }
    return raw as VenueLayoutDto;
}

/** GET /venues/:venueId/seats/availability?eventId=... — seat statuses */
export async function fetchSeatAvailability(
    venueId: string,
    eventId: string,
): Promise<SeatAvailabilityDto> {
    const raw: unknown = await apiFetch<unknown>(
        `/venues/${venueId}/seats/availability?eventId=${eventId}`,
        { cache: 'no-store' },
    );
    const res = raw as Record<string, unknown>;
    if (res.data && typeof res.data === 'object' && 'seats' in (res.data as object)) {
        return res.data as SeatAvailabilityDto;
    }
    return raw as SeatAvailabilityDto;
}

/** POST /venues/:venueId/seats/lock — lock a seat */
export async function lockSeat(
    venueId: string,
    eventId: string,
    seatId: string,
    sessionId: string,
): Promise<LockSeatResponse> {
    const url = `${API_URL}/venues/${venueId}/seats/lock`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        body: JSON.stringify({ eventId, seatId, sessionId }),
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}

/** POST /venues/:venueId/seats/unlock — unlock a seat */
export async function unlockSeat(
    venueId: string,
    eventId: string,
    seatId: string,
    sessionId: string,
): Promise<UnlockSeatResponse> {
    const url = `${API_URL}/venues/${venueId}/seats/unlock`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        body: JSON.stringify({ eventId, seatId, sessionId }),
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}

// ─── CHECKOUT API (client-side) ──────────────────────────────

/** POST /events/:eventId/purchase — create order + initiate payment
 *  FIX C3: idempotencyKey is passed from the caller (generated once on mount)
 */
export async function createPurchase(
    eventId: string,
    payload: CreatePurchasePayload,
    idempotencyKey: string,
): Promise<PurchaseResponse> {
    const url = `${API_URL}/events/${eventId}/purchase`;
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
    };
    // Send session ID for seat lock verification
    if (globalThis.window !== undefined) {
        const sessionId = localStorage.getItem('seatmap_session_id');
        if (sessionId) headers['x-session-id'] = sessionId;
    }
    const res = await fetch(url, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify(payload),
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    // Backend wraps in { data: ..., timestamp: ... }
    const envelope = await res.json();
    return envelope.data ?? envelope;
}

/** GET /orders/:orderId — poll order status */
export async function fetchOrder(orderId: string): Promise<OrderStatusDto> {
    const url = `${API_URL}/orders/${orderId}`;
    const res = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}

/** POST /orders/:orderId/cancel — cancel a pending order */
export async function cancelOrder(orderId: string): Promise<{ orderId: string; status: string }> {
    const url = `${API_URL}/orders/${orderId}/cancel`;
    const res = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}

/** POST /orders/:orderId/confirm-sol — confirm SOL payment */
export async function confirmSolPayment(
    orderId: string,
    txSignature: string,
): Promise<{ orderId: string; status: string }> {
    const url = `${API_URL}/orders/${orderId}/confirm-sol`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        body: JSON.stringify({ txSignature }),
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}

// ─── SERVER-SIDE ORDER FETCH (M4: extracted) ─────────────────

/** POST /orders/:orderId/refund — request a refund for a completed order */
export async function refundOrder(
    orderId: string,
    reason?: string,
): Promise<{ orderId: string; status: string; refundId: string }> {
    const url = `${API_URL}/orders/${orderId}/refund`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ reason: reason || 'Buyer requested refund' }),
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}


/** FIX M4: Shared server-side order fetch for SSR pages */
export async function fetchOrderServer(orderId: string): Promise<OrderStatusDto | null> {
    // FIX m1: Basic UUID format validation before making network request
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(orderId)) return null;

    try {
        const res = await fetch(`${API_URL}/orders/${orderId}`, {
            cache: 'no-store',
        });
        if (!res.ok) return null;
        const envelope = await res.json();
        return envelope.data ?? envelope;
    } catch {
        return null;
    }
}

/**
 * C2 FIX: Server-side fetch for success page — includes walletAuthToken.
 * Uses separate /orders/:id/success endpoint so public polling never leaks it.
 */
export async function fetchOrderForSuccess(orderId: string): Promise<OrderStatusDto | null> {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(orderId)) return null;

    try {
        const res = await fetch(`${API_URL}/orders/${orderId}/success`, {
            cache: 'no-store',
        });
        if (!res.ok) return null;
        const envelope = await res.json();
        return envelope.data ?? envelope;
    } catch {
        return null;
    }
}

// ─── WALLET / PERSONAL CABINET (client-side, auth required) ──

/** POST /auth/token-login — exchange authToken for JWT */
export async function tokenLogin(token: string): Promise<TokenLoginResponse> {
    return apiFetch<TokenLoginResponse>('/auth/token-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
    });
}

/** GET /wallet/tickets/:id — get buyer's ticket details */
export async function fetchMyTicket(jwt: string, ticketId: string): Promise<WalletTicket> {
    const url = `${API_URL}/wallet/tickets/${ticketId}`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${jwt}` },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        cache: 'no-store',
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}

/** GET /wallet/tickets/:id/qr — get fresh QR payload */
export async function fetchMyTicketQr(jwt: string, ticketId: string): Promise<WalletTicketQr> {
    const url = `${API_URL}/wallet/tickets/${ticketId}/qr`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${jwt}` },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        cache: 'no-store',
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}

// ─── BUYER PERSONAL CABINET ─────────────────────────────────

/** POST /auth/buyer-login — Send magic link to buyer email */
export async function sendBuyerMagicLink(
    email: string,
): Promise<{ message: string }> {
    const url = `${API_URL}/auth/buyer-login`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        body: JSON.stringify({ email }),
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}

/** GET /wallet/tickets — Fetch all buyer's tickets */
export async function fetchMyTickets(jwt: string) {
    const url = `${API_URL}/wallet/tickets`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${jwt}` },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        cache: 'no-store',
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}

/** GET /wallet/orders — Fetch all buyer's orders */
export async function fetchMyOrders(jwt: string) {
    const url = `${API_URL}/wallet/orders`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${jwt}` },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        cache: 'no-store',
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    const envelope = await res.json();
    return envelope.data ?? envelope;
}
