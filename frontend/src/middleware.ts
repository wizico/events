import { NextRequest, NextResponse } from 'next/server';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:9000/api/v1';
const SESSION_COOKIE = 'wallet_session';

export async function middleware(request: NextRequest) {
    const { pathname, searchParams } = request.nextUrl;

    // Only protect /my/* routes
    if (!pathname.startsWith('/my')) {
        return NextResponse.next();
    }

    const authToken = searchParams.get('token');
    const buyerToken = searchParams.get('buyer_token');
    const existingSession = request.cookies.get(SESSION_COOKIE)?.value;

    // 1a. If ?buyer_token=xxx present → exchange for buyer JWT
    if (buyerToken) {
        try {
            const res = await fetch(`${API_URL}/auth/buyer-token-login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: buyerToken }),
                signal: AbortSignal.timeout(5000),
            });

            if (!res.ok) {
                const homeUrl = new URL('/', request.url);
                homeUrl.searchParams.set('error', 'invalid_token');
                return NextResponse.redirect(homeUrl);
            }

            const envelope = await res.json();
            const payload = envelope.data ?? envelope;
            const jwt = payload.accessToken;

            if (!jwt) {
                const homeUrl = new URL('/', request.url);
                homeUrl.searchParams.set('error', 'invalid_token');
                return NextResponse.redirect(homeUrl);
            }

            const cleanUrl = new URL(pathname, request.url);
            const response = NextResponse.redirect(cleanUrl);
            response.cookies.set(SESSION_COOKIE, jwt, {
                httpOnly: false,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                maxAge: payload.expiresIn || 86400,
                path: '/',
            });
            return response;
        } catch {
            const homeUrl = new URL('/', request.url);
            homeUrl.searchParams.set('error', 'auth_failed');
            return NextResponse.redirect(homeUrl);
        }
    }

    // 1b. If ?token=xxx present → exchange for attendee JWT (existing flow)
    if (authToken) {
        try {
            const res = await fetch(`${API_URL}/auth/token-login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: authToken }),
                signal: AbortSignal.timeout(5000),
            });

            if (!res.ok) {
                // Invalid token → redirect to home
                const homeUrl = new URL('/', request.url);
                homeUrl.searchParams.set('error', 'invalid_token');
                return NextResponse.redirect(homeUrl);
            }

            const envelope = await res.json();
            // API wraps responses in { data: { ... } } envelope
            const payload = envelope.data ?? envelope;
            const jwt = payload.accessToken;

            if (!jwt) {
                const homeUrl = new URL('/', request.url);
                homeUrl.searchParams.set('error', 'invalid_token');
                return NextResponse.redirect(homeUrl);
            }

            // Strip token from URL and redirect
            const cleanUrl = new URL(pathname, request.url);
            const response = NextResponse.redirect(cleanUrl);
            response.cookies.set(SESSION_COOKIE, jwt, {
                httpOnly: false, // Client components need to read JWT for API calls
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                maxAge: payload.expiresIn || 86400,
                path: '/',
            });
            return response;
        } catch {
            // Network error → redirect to home
            const homeUrl = new URL('/', request.url);
            homeUrl.searchParams.set('error', 'auth_failed');
            return NextResponse.redirect(homeUrl);
        }
    }

    // 2. No session cookie → redirect to home
    if (!existingSession) {
        const homeUrl = new URL('/', request.url);
        homeUrl.searchParams.set('error', 'no_session');
        return NextResponse.redirect(homeUrl);
    }

    // FIX M5: Validate JWT expiry before allowing through
    try {
        const payloadB64 = existingSession.split('.')[1];
        if (payloadB64) {
            const payload = JSON.parse(atob(payloadB64));
            if (payload.exp && payload.exp * 1000 < Date.now()) {
                // JWT expired — clear cookie and redirect
                const homeUrl = new URL('/', request.url);
                homeUrl.searchParams.set('error', 'no_session');
                const response = NextResponse.redirect(homeUrl);
                response.cookies.delete(SESSION_COOKIE);
                return response;
            }
        }
    } catch {
        // Malformed JWT — clear and redirect
        const homeUrl = new URL('/', request.url);
        homeUrl.searchParams.set('error', 'invalid_token');
        const response = NextResponse.redirect(homeUrl);
        response.cookies.delete(SESSION_COOKIE);
        return response;
    }

    // 3. Has valid session → allow through
    return NextResponse.next();
}

export const config = {
    matcher: ['/my/:path*'],
};
