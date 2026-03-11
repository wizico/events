import { NextRequest, NextResponse } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:9000/api/v1';
const SESSION_COOKIE = 'wallet_session';

/** next-intl middleware handles locale detection & prefix */
const intlMiddleware = createMiddleware(routing);

/**
 * Extract locale from pathname prefix.
 * e.g. '/ru/my/tickets' → 'ru', '/en/events' → 'en'
 */
function extractLocale(pathname: string): string {
    const match = /^\/(ru|kz|en)(\/|$)/.exec(pathname);
    return match?.[1] ?? routing.defaultLocale;
}

/**
 * Build locale-aware redirect URL.
 * Always preserves the current locale prefix.
 */
function localeHomeUrl(request: NextRequest, locale: string, error?: string): URL {
    const homeUrl = new URL(`/${locale}/`, request.url);
    if (error) homeUrl.searchParams.set('error', error);
    return homeUrl;
}

export async function middleware(request: NextRequest) {
    const { pathname, searchParams } = request.nextUrl;
    const locale = extractLocale(pathname);

    // Strip locale prefix for route matching
    const pathWithoutLocale = pathname.replace(/^\/(ru|kz|en)/, '') || '/';

    // ── Auth guard for /{locale}/my/* routes ─────────────────────
    if (pathWithoutLocale.startsWith('/my')) {
        const authToken = searchParams.get('token');
        const buyerToken = searchParams.get('buyer_token');
        const existingSession = request.cookies.get(SESSION_COOKIE)?.value;

        // 1a. ?buyer_token=xxx → exchange for buyer JWT
        if (buyerToken) {
            try {
                const res = await fetch(`${API_URL}/auth/buyer-token-login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token: buyerToken }),
                    signal: AbortSignal.timeout(5000),
                });

                if (!res.ok) {
                    return NextResponse.redirect(localeHomeUrl(request, locale, 'invalid_token'));
                }

                const envelope = await res.json();
                const payload = envelope.data ?? envelope;
                const jwt = payload.accessToken;

                if (!jwt) {
                    return NextResponse.redirect(localeHomeUrl(request, locale, 'invalid_token'));
                }

                const cleanUrl = new URL(`/${locale}${pathWithoutLocale}`, request.url);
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
                return NextResponse.redirect(localeHomeUrl(request, locale, 'auth_failed'));
            }
        }

        // 1b. ?token=xxx → exchange for attendee JWT
        if (authToken) {
            try {
                const res = await fetch(`${API_URL}/auth/token-login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token: authToken }),
                    signal: AbortSignal.timeout(5000),
                });

                if (!res.ok) {
                    return NextResponse.redirect(localeHomeUrl(request, locale, 'invalid_token'));
                }

                const envelope = await res.json();
                const payload = envelope.data ?? envelope;
                const jwt = payload.accessToken;

                if (!jwt) {
                    return NextResponse.redirect(localeHomeUrl(request, locale, 'invalid_token'));
                }

                const cleanUrl = new URL(`/${locale}${pathWithoutLocale}`, request.url);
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
                return NextResponse.redirect(localeHomeUrl(request, locale, 'auth_failed'));
            }
        }

        // 2. No session → redirect to locale home
        if (!existingSession) {
            return NextResponse.redirect(localeHomeUrl(request, locale, 'no_session'));
        }

        // 3. Validate JWT expiry
        try {
            const payloadB64 = existingSession.split('.')[1];
            if (payloadB64) {
                const payload = JSON.parse(atob(payloadB64));
                if (payload.exp && payload.exp * 1000 < Date.now()) {
                    const response = NextResponse.redirect(localeHomeUrl(request, locale, 'no_session'));
                    response.cookies.delete(SESSION_COOKIE);
                    return response;
                }
            }
        } catch {
            const response = NextResponse.redirect(localeHomeUrl(request, locale, 'invalid_token'));
            response.cookies.delete(SESSION_COOKIE);
            return response;
        }
    }

    // ── i18n middleware: locale detection, redirect, rewrite ──────
    return intlMiddleware(request);
}

export const config = {
    // Match all pathnames except API, _next, _vercel, and files with extensions
    // eslint-disable-next-line -- Next.js requires static config, String.raw breaks build
    matcher: '/((?!api|_next|_vercel|.*\\..*).*)' ,
};
