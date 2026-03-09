'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import styles from './Toast.module.css';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
    id: number;
    message: string;
    variant: ToastVariant;
    exiting?: boolean;
}

let toastId = 0;
let addToastGlobal: ((message: string, variant?: ToastVariant) => void) | null = null;

/** Global toast function — call from anywhere after ToastProvider is mounted */
export function toast(message: string, variant: ToastVariant = 'info') {
    addToastGlobal?.(message, variant);
}

/** Toast container — mount once in layout */
export function ToastProvider() {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

    const removeToast = useCallback((id: number) => {
        // M3 fix: clear auto-dismiss timer on manual dismiss
        const existing = timersRef.current.get(id);
        if (existing) { clearTimeout(existing); timersRef.current.delete(id); }
        // Start exit animation
        setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
        // Remove after animation (300ms)
        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 300);
    }, []);

    const addToast = useCallback(
        (message: string, variant: ToastVariant = 'info') => {
            const id = ++toastId;
            setToasts((prev) => [...prev, { id, message, variant }]);
            // Auto-dismiss after 4s
            const timer = setTimeout(() => removeToast(id), 4000);
            timersRef.current.set(id, timer);
        },
        [removeToast],
    );

    // Register global toast function
    useEffect(() => {
        if (process.env.NODE_ENV === 'development' && addToastGlobal) {
            console.warn('ToastProvider: overriding existing toast handler — ensure single mount');
        }
        addToastGlobal = addToast;
        return () => {
            addToastGlobal = null;
        };
    }, [addToast]);

    // Cleanup timers
    useEffect(() => {
        return () => {
            timersRef.current.forEach((timer) => clearTimeout(timer));
        };
    }, []);

    if (toasts.length === 0) return null;

    return (
        <div className={styles.container} aria-live="polite">
            {toasts.map((t) => (
                <div
                    key={t.id}
                    className={`${styles.toast} ${styles[t.variant]} ${t.exiting ? styles.exiting : ''}`}
                    role="alert"
                >
                    <span className={styles.icon}>
                        {t.variant === 'success' && '✓'}
                        {t.variant === 'error' && '✕'}
                        {t.variant === 'info' && 'ℹ'}
                    </span>
                    <span className={styles.message}>{t.message}</span>
                    <button
                        type="button"
                        className={styles.close}
                        onClick={() => removeToast(t.id)}
                        aria-label="Закрыть уведомление"
                    >
                        ×
                    </button>
                </div>
            ))}
        </div>
    );
}
