/**
 * Client-side auth utilities for the personal cabinet (/my/*).
 * FIX C3: Extracted from duplicated code in ticket pages.
 */

const SESSION_COOKIE = 'wallet_session';

/** Read the JWT session token from the browser cookie */
export function getSessionCookie(): string {
    if (typeof document === 'undefined') return '';
    const match = document.cookie.match(
        new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]*)`),
    );
    return match?.[1] ?? '';
}

/** Clear the session cookie (e.g. on 401 / expired JWT) — FIX m3 */
export function clearSessionCookie(): void {
    if (typeof document === 'undefined') return;
    document.cookie = `${SESSION_COOKIE}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}
