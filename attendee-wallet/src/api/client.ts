import type { AuthResponse, TicketData, QrData } from '../types';

const API_BASE = 'http://localhost:9000/api/v1';

let accessToken: string | null = null;

export function setAccessToken(token: string) {
    accessToken = token;
    sessionStorage.setItem('jwt', token);
}

export function getStoredToken(): string | null {
    if (accessToken) return accessToken;
    const stored = sessionStorage.getItem('jwt');
    if (stored) {
        accessToken = stored;
        return stored;
    }
    return null;
}

export function clearToken() {
    accessToken = null;
    sessionStorage.removeItem('jwt');
}

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...options?.headers,
        },
    });

    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `HTTP ${res.status}`);
    }

    // Backend wraps all responses in { data, timestamp } via TransformInterceptor
    const json = await res.json();
    return json.data !== undefined ? json.data : json;
}

export async function tokenLogin(token: string): Promise<AuthResponse> {
    return fetchApi<AuthResponse>('/auth/token-login', {
        method: 'POST',
        body: JSON.stringify({ token }),
    });
}

export async function getTicket(): Promise<TicketData> {
    return fetchApi<TicketData>('/wallet/ticket');
}

export async function getQr(): Promise<QrData> {
    return fetchApi<QrData>('/wallet/ticket/qr');
}

export async function createListing(ticketId: string, price: number, currency: string): Promise<unknown> {
    return fetchApi('/marketplace/listings', {
        method: 'POST',
        body: JSON.stringify({ ticketId, price, currency }),
    });
}
