import { API_URL } from './config';
import type {
    PublicEventDto,
    PublicEventDetailDto,
    PaginatedResponse,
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

/** Generic fetch wrapper with error handling and timeout (M2, M9) */
async function apiFetch<T>(
    path: string,
    options?: NextFetchOptions,
): Promise<T> {
    const url = `${API_URL}${path}`;
    const res = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        ...options,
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
    page?: number;
    limit?: number;
}

/** Build URLSearchParams from event fetch params */
function buildEventSearchParams(params?: FetchEventsParams): string {
    const searchParams = new URLSearchParams();
    if (params?.status) searchParams.set('status', params.status);
    if (params?.city) searchParams.set('city', params.city);
    if (params?.category) searchParams.set('category', params.category);
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.limit) searchParams.set('limit', String(params.limit));
    return searchParams.toString();
}

/** Fetch paginated list of public events — server side with ISR */
export async function fetchEvents(
    params?: FetchEventsParams,
): Promise<PaginatedResponse<PublicEventDto>> {
    const qs = buildEventSearchParams(params);
    const res = await apiFetch<BackendPaginatedEnvelope<PublicEventDto>>(
        `/events/public${qs ? `?${qs}` : ''}`,
        { next: { revalidate: 60 } },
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
): Promise<PublicEventDetailDto> {
    const res = await apiFetch<{ data: PublicEventDetailDto }>(
        `/events/public/${slug}`,
        { cache: 'no-store' },
    );
    return res.data;
}

/** Fetch featured events */
export async function fetchFeaturedEvents(): Promise<PublicEventDto[]> {
    const res = await apiFetch<{ data: PublicEventDto[] | null }>(
        '/events/public/featured',
        { next: { revalidate: 60 } },
    );
    // m3: Guard against non-array response
    return Array.isArray(res.data) ? res.data : [];
}
