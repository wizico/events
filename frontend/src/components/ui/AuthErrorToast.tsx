'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

const ERROR_MESSAGES: Record<string, string> = {
    no_session: 'Для доступа к билетам перейдите по ссылке из email',
    invalid_token: 'Ссылка недействительна или истекла',
    auth_failed: 'Ошибка авторизации. Попробуйте ещё раз',
};

/**
 * C5 FIX: Shows error toast when user is redirected from /my/* with ?error=
 */
export function AuthErrorToast() {
    const searchParams = useSearchParams();
    const errorCode = searchParams.get('error');
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        if (errorCode && ERROR_MESSAGES[errorCode]) {
            setVisible(true);
            // Auto-dismiss after 5 seconds
            const timer = setTimeout(() => setVisible(false), 5000);
            // Clean URL without reload
            window.history.replaceState({}, '', '/');
            return () => clearTimeout(timer);
        }
    }, [errorCode]);

    if (!visible || !errorCode) return null;

    return (
        <div
            role="alert"
            style={{
                position: 'fixed',
                top: 20,
                left: '50%',
                transform: 'translateX(-50%)',
                background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)',
                color: '#f0f0f0',
                padding: '14px 24px',
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.1)',
                boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                zIndex: 9999,
                fontSize: 14,
                maxWidth: 'calc(100vw - 40px)',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                animation: 'fadeInDown 0.3s ease-out',
            }}
        >
            <span style={{ fontSize: 18 }}>⚠️</span>
            <span>{ERROR_MESSAGES[errorCode] ?? 'Произошла ошибка'}</span>
            <button
                onClick={() => setVisible(false)}
                style={{
                    background: 'none',
                    border: 'none',
                    color: '#888',
                    cursor: 'pointer',
                    fontSize: 18,
                    padding: '0 0 0 8px',
                    lineHeight: 1,
                }}
                aria-label="Закрыть"
            >
                ×
            </button>
        </div>
    );
}
