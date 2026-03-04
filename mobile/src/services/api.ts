import * as SecureStore from 'expo-secure-store';

const API_BASE_URL = 'http://localhost:9000';
const TOKEN_KEY = 'jwt_token';

/**
 * Get stored JWT token
 */
export async function getToken(): Promise<string | null> {
    return SecureStore.getItemAsync(TOKEN_KEY);
}

/**
 * Store JWT token
 */
export async function setToken(token: string): Promise<void> {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
}

/**
 * Remove stored JWT token (logout)
 */
export async function removeToken(): Promise<void> {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
}

/**
 * Authenticated fetch wrapper
 */
export async function apiFetch<T = any>(
    path: string,
    options: RequestInit = {},
): Promise<T> {
    const token = await getToken();

    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>),
    };

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers,
    });

    if (!response.ok) {
        const body = await response.text();
        throw new Error(`API ${response.status}: ${body}`);
    }

    return response.json();
}

/**
 * Auth: get nonce for wallet
 */
export async function getNonce(wallet: string) {
    return apiFetch<{ nonce: string }>(`/auth/nonce?wallet=${encodeURIComponent(wallet)}`);
}

/**
 * Auth: login with wallet signature
 */
export async function login(wallet: string, signature: string, nonce: string) {
    const data = await apiFetch<{ access_token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ wallet, signature, nonce }),
    });
    await setToken(data.access_token);
    return data;
}

/**
 * Get list of active events
 */
export async function getEvents() {
    return apiFetch<any[]>('/events');
}

/**
 * Get event by ID
 */
export async function getEvent(id: string) {
    return apiFetch<any>(`/events/${id}`);
}
