'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { sendBuyerMagicLink } from '@/lib/api';
import styles from './BuyerLoginModal.module.css';

interface BuyerLoginModalProps {
    onClose: () => void;
}

export function BuyerLoginModal({ onClose }: Readonly<BuyerLoginModalProps>) {
    const t = useTranslations('auth.buyerLogin');
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!email.trim()) return;

        setLoading(true);
        setError(null);

        try {
            await sendBuyerMagicLink(email.trim());
            setSent(true);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Error';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
        <div className={styles.overlay} onClick={onClose} role="presentation">
            <div className={styles.modal} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" tabIndex={-1}>
                <button className={styles.closeBtn} onClick={onClose} aria-label="Close">
                    ✕
                </button>

                {sent ? (
                    /* Success state */
                    <div className={styles.successState}>
                        <div className={styles.successIcon}>✉️</div>
                        <h2 className={styles.title}>{t('success', { email })}</h2>
                        <p className={styles.text}>
                            {t('success', { email })}
                        </p>
                        <button className={styles.btnPrimary} onClick={onClose}>
                            OK
                        </button>
                    </div>
                ) : (
                    /* Email form */
                    <form onSubmit={handleSubmit}>
                        <div className={styles.iconWrap}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={styles.icon}>
                                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                                <circle cx="9" cy="7" r="4" />
                                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                            </svg>
                        </div>
                        <h2 className={styles.title}>{t('title')}</h2>
                        <p className={styles.text}>
                            {t('description')}
                        </p>

                        <div className={styles.field}>
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder={t('emailPlaceholder')}
                                className={styles.input}
                                required
                                autoFocus
                                disabled={loading}
                            />
                        </div>

                        {error && <p className={styles.error}>{error}</p>}

                        <button
                            type="submit"
                            className={styles.btnPrimary}
                            disabled={loading || !email.trim()}
                        >
                            {loading ? t('sending') : t('submit')}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
