'use client';

import React, {
    createContext,
    useContext,
    useState,
    useCallback,
    useRef,
    useEffect,
} from 'react';
import styles from './Toast.module.css';

type ToastVariant = 'success' | 'error' | 'warning' | 'info';

interface Toast {
    id: string;
    variant: ToastVariant;
    title: string;
    message?: string;
}

interface ToastContextValue {
    toast: (variant: ToastVariant, title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
    toast: () => { },
});

export function useToast() {
    return useContext(ToastContext);
}

const ICONS: Record<ToastVariant, string> = {
    success: '✅',
    error: '❌',
    warning: '⚠️',
    info: 'ℹ️',
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const timeoutsRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

    /* C6 fix: cleanup all pending timeouts on unmount */
    useEffect(() => {
        const ref = timeoutsRef.current;
        return () => {
            ref.forEach((t) => clearTimeout(t));
            ref.clear();
        };
    }, []);

    const removeToast = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        const timeout = timeoutsRef.current.get(id);
        if (timeout) {
            clearTimeout(timeout);
            timeoutsRef.current.delete(id);
        }
    }, []);

    const toast = useCallback(
        (variant: ToastVariant, title: string, message?: string) => {
            const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
            setToasts((prev) => [...prev, { id, variant, title, message }]);

            const timeout = setTimeout(() => removeToast(id), 5000);
            timeoutsRef.current.set(id, timeout);
        },
        [removeToast],
    );

    return (
        <ToastContext.Provider value={{ toast }}>
            {children}
            <div className={styles.toastContainer}>
                {toasts.map((t) => (
                    <div key={t.id} className={`${styles.toast} ${styles[t.variant]}`}>
                        <span className={styles.icon}>{ICONS[t.variant]}</span>
                        <div className={styles.content}>
                            <div className={styles.title}>{t.title}</div>
                            {t.message && <div className={styles.message}>{t.message}</div>}
                        </div>
                        <button
                            className={styles.closeBtn}
                            onClick={() => removeToast(t.id)}
                            aria-label="Dismiss"
                        >
                            ✕
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
