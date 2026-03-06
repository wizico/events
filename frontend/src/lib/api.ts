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

/** Generic fetch wrapper with error handling and timeout (M2, M9) */
async function apiFetch<T>(
    path: string,
    options?: RequestInit,
): Promise<T> {
    const url = `${API_URL}${path}`;
    const res = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
        ...options,
        // M2: Don't set Content-Type on requests without a body
    });

    if (!res.ok) {
        const body = await res.text().catch(() => 'Unknown error');
        throw new ApiError(res.status, body);
    }

    return res.json();
}

/** Fetch paginated list of public events (C2: single source of truth) */
export async function fetchEvents(params?: {
    status?: string;
    city?: string;
    category?: string;
    page?: number;
    limit?: number;
}): Promise<PaginatedResponse<PublicEventDto>> {
    const searchParams = new URLSearchParams();
    if (params?.status) searchParams.set('status', params.status);
    if (params?.city) searchParams.set('city', params.city);
    if (params?.category) searchParams.set('category', params.category);
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.limit) searchParams.set('limit', String(params.limit));

    const qs = searchParams.toString();
    return apiFetch<PaginatedResponse<PublicEventDto>>(
        `/events/public${qs ? `?${qs}` : ''}`,
        { next: { revalidate: 60 } } as RequestInit,
    );
}

/** Fetch single event by slug */
export async function fetchEventBySlug(
    slug: string,
): Promise<PublicEventDetailDto> {
    return apiFetch<PublicEventDetailDto>(`/events/public/${slug}`, {
        cache: 'no-store',
    });
}

/** Fetch featured events */
export async function fetchFeaturedEvents(): Promise<PublicEventDto[]> {
    const res = await apiFetch<{ data: PublicEventDto[] }>(
        '/events/public/featured',
        { next: { revalidate: 60 } } as RequestInit,
    );
    return res.data;
}
