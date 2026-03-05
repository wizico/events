import * as SecureStore from 'expo-secure-store';

const API_BASE_URL = 'http://10.40.206.58:9000/api/v1';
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
 * Authenticated fetch wrapper.
 * Backend wraps all responses in { data: ... } — we unwrap automatically.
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
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || `API ${response.status}`);
    }

    const json = await response.json();
    // Unwrap backend envelope { data: ... }
    return json.data !== undefined ? json.data : json;
}

/**
 * Auth: email/password login
 */
export async function emailLogin(email: string, password: string) {
    const data = await apiFetch<{ accessToken: string; user: any }>('/auth/email-login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
    });
    await setToken(data.accessToken);
    return data;
}

/**
 * Get list of events.
 * Backend returns { events: Event[], meta: { total, page, ... } }
 * after envelope unwrap.
 */
export async function getEvents() {
    const result = await apiFetch<{ events: any[]; meta: any }>('/events');
    return Array.isArray(result) ? result : (result.events ?? []);
}

/**
 * Get event by ID
 */
export async function getEvent(id: string) {
    return apiFetch<any>(`/events/${id}`);
}
