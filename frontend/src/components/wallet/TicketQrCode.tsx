'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import QRCode from 'qrcode';
import { fetchMyTicketQr } from '@/lib/api';
import { Spinner } from '@/components/ui/Spinner';
import type { WalletTicketQr } from '@/lib/types';
import styles from './TicketQrCode.module.css';

interface TicketQrCodeProps {
    jwt: string;
    ticketId: string;
    onFullscreen?: (qrDataUrl: string) => void;
}

export function TicketQrCode({ jwt, ticketId, onFullscreen }: Readonly<TicketQrCodeProps>) {
    const [qrData, setQrData] = useState<WalletTicketQr | null>(null);
    const [qrDataUrl, setQrDataUrl] = useState<string>('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [secondsUntilRefresh, setSecondsUntilRefresh] = useState(0);

    // FIX M3: Use refs to avoid stale closures in setTimeout
    const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const jwtRef = useRef(jwt);
    jwtRef.current = jwt;

    // FIX M3: refreshCount state triggers re-fetch instead of recursive setTimeout
    const [refreshCount, setRefreshCount] = useState(0);

    const loadQr = useCallback(async () => {
        setError(null);
        try {
            const data = await fetchMyTicketQr(jwtRef.current, ticketId);
            setQrData(data);

            // Generate QR image from payload
            const dataUrl = await QRCode.toDataURL(data.qrPayload, {
                width: 280,
                margin: 0,
                color: { dark: '#1c1917', light: '#ffffff' },
                errorCorrectionLevel: 'M',
            });
            setQrDataUrl(dataUrl);

            // Calculate seconds until refresh
            const refreshAt = new Date(data.refreshAfter).getTime();
            const now = Date.now();
            const msUntilRefresh = Math.max(0, refreshAt - now);
            const totalSeconds = Math.ceil(msUntilRefresh / 1000);

            setSecondsUntilRefresh(totalSeconds);

            // FIX M4: Start countdown interval once per QR load, clean up previous
            if (countdownRef.current) clearInterval(countdownRef.current);
            let remaining = totalSeconds;
            countdownRef.current = setInterval(() => {
                remaining -= 1;
                if (remaining <= 0) {
                    if (countdownRef.current) clearInterval(countdownRef.current);
                    setSecondsUntilRefresh(0);
                } else {
                    setSecondsUntilRefresh(remaining);
                }
            }, 1000);

            // FIX M3: Schedule refresh via state update, not recursive function call
            if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
            refreshTimerRef.current = setTimeout(() => {
                setRefreshCount((c) => c + 1);
            }, msUntilRefresh);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Не удалось загрузить QR-код';
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, []);

    // Initial load + auto-refresh on refreshCount change
    useEffect(() => {
        loadQr();
        return () => {
            if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
            if (countdownRef.current) clearInterval(countdownRef.current);
        };
    }, [loadQr, refreshCount]);

    const formatCountdown = (seconds: number): string => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    if (loading && !qrDataUrl) {
        return (
            <div className={styles.qrLoading}>
                <Spinner size="lg" />
                <span>Генерация QR-кода...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className={styles.qrError}>
                <p>{error}</p>
                <button className={styles.retryBtn} onClick={loadQr}>
                    Повторить
                </button>
            </div>
        );
    }

    const isUrgent = secondsUntilRefresh < 30;

    return (
        <div className={styles.qrContainer}>
            {qrDataUrl && (
                <img
                    src={qrDataUrl}
                    alt="QR-код билета"
                    className={styles.qrCanvas}
                    width={280}
                    height={280}
                />
            )}

            <div className={styles.qrMeta}>
                <span>
                    <span className={styles.statusDot} />
                    Обновление через{' '}
                    <span
                        className={`${styles.refreshTimer} ${isUrgent ? styles.refreshTimerUrgent : ''}`}
                    >
                        {formatCountdown(secondsUntilRefresh)}
                    </span>
                </span>
                {qrData && (
                    <span>
                        Действителен до{' '}
                        {new Date(qrData.expiresAt).toLocaleTimeString('ru-RU', {
                            hour: '2-digit',
                            minute: '2-digit',
                        })}
                    </span>
                )}
            </div>

            <div className={styles.qrActions}>
                <button
                    className={styles.fullscreenBtn}
                    onClick={() => onFullscreen?.(qrDataUrl)}
                    aria-label="Полноэкранный QR"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                    </svg>
                    На весь экран
                </button>
            </div>
        </div>
    );
}
