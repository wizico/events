'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { API_URL } from '@/lib/config';
import styles from './page.module.css';

type VerifyState = 'loading' | 'success' | 'error' | 'already';

export default function VerifyEmailPage() {
    const t = useTranslations('verifyEmail');
    return (
        <Suspense fallback={
            <div className={styles.page}>
                <div className={styles.card}>
                    <div className={styles.loading}>
                        <div className={styles.spinner} />
                        <p className={styles.loadingText}>{t('loading')}</p>
                    </div>
                </div>
            </div>
        }>
            <VerifyEmailContent />
        </Suspense>
    );
}

function VerifyEmailContent() {
    const t = useTranslations('verifyEmail');
    const params = useSearchParams();
    const token = params.get('token');
    const [state, setState] = useState<VerifyState>('loading');
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        if (!token) {
            setState('error');
            setErrorMsg(t('missingToken'));
            return;
        }

        (async () => {
            try {
                const res = await fetch(
                    `${API_URL}/auth/verify-email?token=${encodeURIComponent(token)}`,
                    { method: 'POST' },
                );

                if (!res.ok) {
                    const body = await res.json().catch(() => ({}));
                    throw new Error(body.message || `${t('errorGeneric')} (${res.status})`);
                }

                const data = await res.json();
                const envelope = data?.data ?? data;

                if (envelope?.message?.includes('already')) {
                    setState('already');
                } else {
                    setState('success');
                }
            } catch (err) {
                setState('error');
                setErrorMsg(err instanceof Error ? err.message : t('errorGeneric'));
            }
        })();
    }, [token, t]);

    const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3000';

    return (
        <div className={styles.page}>
            <div className={styles.card}>
                {state === 'loading' && (
                    <div className={styles.loading}>
                        <div className={styles.spinner} />
                        <p className={styles.loadingText}>{t('verifying')}</p>
                    </div>
                )}

                {state === 'success' && (
                    <>
                        <div className={styles.icon}>
                            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
                        </div>
                        <h1 className={styles.title}>{t('success')}</h1>
                        <p className={styles.text}>
                            {t('successText')}
                        </p>
                        <a href={adminUrl} className={styles.linkButton}>
                            {t('loginPanel')}
                        </a>
                    </>
                )}

                {state === 'already' && (
                    <>
                        <div className={styles.icon}>
                            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></svg>
                        </div>
                        <h1 className={styles.title}>{t('alreadyVerified')}</h1>
                        <p className={styles.text}>
                            {t('alreadyVerifiedText')}
                        </p>
                        <a href={adminUrl} className={styles.linkButton}>
                            {t('loginPanel')}
                        </a>
                    </>
                )}

                {state === 'error' && (
                    <>
                        <div className={styles.icon}>
                            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" /></svg>
                        </div>
                        <h1 className={styles.title}>{t('error')}</h1>
                        <div className={styles.error} role="alert">
                            {errorMsg}
                        </div>
                        <p className={styles.text}>
                            {t('errorText')}
                        </p>
                        <Link href="/register" className={styles.linkButton}>
                            {t('retryRegister')}
                        </Link>
                    </>
                )}
            </div>
        </div>
    );
}
