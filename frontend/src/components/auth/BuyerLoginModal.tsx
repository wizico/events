'use client';

import { useState } from 'react';
import { sendBuyerMagicLink } from '@/lib/api';
import styles from './BuyerLoginModal.module.css';

interface BuyerLoginModalProps {
    onClose: () => void;
}

export function BuyerLoginModal({ onClose }: Readonly<BuyerLoginModalProps>) {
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
            const msg = err instanceof Error ? err.message : 'Ошибка отправки';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
        <div className={styles.overlay} onClick={onClose} role="presentation">
            <div className={styles.modal} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" tabIndex={-1}>
                <button className={styles.closeBtn} onClick={onClose} aria-label="Закрыть">
                    ✕
                </button>

                {sent ? (
                    /* Success state */
                    <div className={styles.successState}>
                        <div className={styles.successIcon}>✉️</div>
                        <h2 className={styles.title}>Проверьте почту</h2>
                        <p className={styles.text}>
                            Если у вас есть заказы, мы отправили ссылку для входа на{' '}
                            <strong>{email}</strong>. Ссылка действительна 15 минут.
                        </p>
                        <button className={styles.btnPrimary} onClick={onClose}>
                            Понятно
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
                        <h2 className={styles.title}>Вход в личный кабинет</h2>
                        <p className={styles.text}>
                            Введите email, указанный при покупке билетов.
                            Мы отправим ссылку для входа.
                        </p>

                        <div className={styles.field}>
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="email@example.com"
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
                            {loading ? 'Отправка...' : 'Отправить ссылку'}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
