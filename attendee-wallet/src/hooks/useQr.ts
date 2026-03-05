import { useState, useEffect, useCallback, useRef } from 'react';
import { getQr } from '../api/client';
import type { QrData } from '../types';

const QR_TTL_MS = 5 * 60 * 1000; // 5 minutes

/** Mock QR data for demo mode */
function createMockQr(): QrData {
    const now = Date.now();
    return {
        qrPayload: btoa(JSON.stringify({
            v: 1,
            eid: 'mock-event-001',
            tid: 'mock-ticket-001',
            mint: '9WzDXtg3mPxNS2DKq1rSJnBtAWWM',
            wal: 'BvZpFq7cJ0kTfXhWuP8dMn2xLR',
            exp: Math.floor((now + QR_TTL_MS) / 1000),
            non: Math.random().toString(36).slice(2),
            sig: 'mock-signature',
        })),
        expiresAt: new Date(now + QR_TTL_MS).toISOString(),
        refreshAfter: new Date(now + QR_TTL_MS - 60_000).toISOString(),
    };
}

export function useQr(isMock: boolean, isAuthenticated: boolean) {
    const [qr, setQr] = useState<QrData | null>(null);
    const [secondsLeft, setSecondsLeft] = useState(300);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const fetchQr = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);

            let data: QrData;
            if (isMock) {
                data = createMockQr();
            } else if (!isAuthenticated) {
                return;
            } else {
                data = await getQr();
            }

            setQr(data);

            // Calculate seconds until expiry
            const expiresMs = new Date(data.expiresAt).getTime() - Date.now();
            setSecondsLeft(Math.max(0, Math.floor(expiresMs / 1000)));

            // Schedule next refresh
            const refreshMs = new Date(data.refreshAfter).getTime() - Date.now();
            if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
            refreshTimerRef.current = setTimeout(() => {
                fetchQr();
            }, Math.max(0, refreshMs));
        } catch (err: unknown) {
            // Extract error message
            const message = err instanceof Error ? err.message : 'Не удалось загрузить QR-код';

            // Don't retry on permanent errors (4xx — e.g. "ticket used", "ticket revoked")
            const isPermanent = message.includes('409') || message.includes('404')
                || message.includes('used') || message.includes('revoked')
                || message.includes('expired') || message.includes('CONFLICT');

            setError(message);
            setQr(null);

            if (!isPermanent) {
                // Retry transient errors in 10 seconds
                if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
                refreshTimerRef.current = setTimeout(fetchQr, 10_000);
            }
        } finally {
            setLoading(false);
        }
    }, [isMock, isAuthenticated]);

    // Initial fetch
    useEffect(() => {
        fetchQr();
        return () => {
            if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        };
    }, [fetchQr]);

    // Countdown timer (tick every second)
    useEffect(() => {
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
            setSecondsLeft(s => Math.max(0, s - 1));
        }, 1000);

        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [qr]);

    return { qr, secondsLeft, loading, error, refresh: fetchQr };
}
