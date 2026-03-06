'use client';

import { useEffect, useCallback } from 'react';
import styles from './QrFullscreen.module.css';

interface QrFullscreenProps {
    qrDataUrl: string;
    onClose: () => void;
}

export function QrFullscreen({ qrDataUrl, onClose }: QrFullscreenProps) {
    const handleKeyDown = useCallback(
        (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        },
        [onClose],
    );

    useEffect(() => {
        document.addEventListener('keydown', handleKeyDown);
        // Try to request wake lock for mobile brightness
        let wakeLock: WakeLockSentinel | null = null;
        if ('wakeLock' in navigator) {
            navigator.wakeLock
                .request('screen')
                .then((wl) => { wakeLock = wl; })
                .catch(() => { /* not supported or denied */ });
        }

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            wakeLock?.release().catch(() => { });
        };
    }, [handleKeyDown]);

    return (
        <div
            className={styles.overlay}
            onClick={onClose}
            role="dialog"
            aria-label="QR-код на весь экран"
        >
            <button
                className={styles.closeBtn}
                onClick={onClose}
                aria-label="Закрыть"
            >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6 6 18M6 6l12 12" />
                </svg>
            </button>

            <img
                src={qrDataUrl}
                alt="QR-код билета"
                className={styles.qrImage}
                onClick={(e) => e.stopPropagation()}
            />

            <p className={styles.hint}>
                Нажмите в любое место или Esc для выхода
            </p>
        </div>
    );
}
