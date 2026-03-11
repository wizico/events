'use client';

import React, { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { API_URL } from '@/lib/config';
import styles from './page.module.css';

export default function RegisterPage() {
    const t = useTranslations('register');
    const [form, setForm] = useState({
        email: '',
        password: '',
        displayName: '',
        companyName: '',
        phone: '',
        city: '',
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const res = await fetch(`${API_URL}/auth/register-organizer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            });

            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body.message || `${t('errorGeneric')} (${res.status})`);
            }

            setSuccess(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('errorGeneric'));
        } finally {
            setLoading(false);
        }
    };

    if (success) {
        return (
            <div className={styles.page}>
                <div className={styles.card}>
                    <div className={styles.success}>
                        <div className={styles.successIcon}>
                            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
                        </div>
                        <h1 className={styles.successTitle}>{t('checkEmail')}</h1>
                        <p className={styles.successText} dangerouslySetInnerHTML={{ __html: t('emailSent', { email: form.email }) }} />
                        <Link href="/" className={styles.linkButton}>
                            {t('backHome')}
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.page}>
            <div className={styles.card}>

                <h1 className={styles.title}>{t('title')}</h1>
                <p className={styles.subtitle}>
                    {t('subtitle')}
                </p>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <div>
                        <label htmlFor="reg-email" className={styles.label}>{t('email')}</label>
                        <input
                            id="reg-email"
                            type="email"
                            name="email"
                            className={styles.input}
                            placeholder={t('emailPlaceholder')}
                            value={form.email}
                            onChange={handleChange}
                            required
                            autoComplete="email"
                        />
                    </div>

                    <div>
                        <label htmlFor="reg-password" className={styles.label}>{t('password')}</label>
                        <input
                            id="reg-password"
                            type="password"
                            name="password"
                            className={styles.input}
                            placeholder={t('passwordPlaceholder')}
                            value={form.password}
                            onChange={handleChange}
                            required
                            minLength={8}
                            autoComplete="new-password"
                        />
                    </div>

                    <div className={styles.fieldGroup}>
                        <div>
                            <label htmlFor="reg-displayName" className={styles.label}>{t('displayName')}</label>
                            <input
                                id="reg-displayName"
                                type="text"
                                name="displayName"
                                className={styles.input}
                                placeholder={t('displayNamePlaceholder')}
                                value={form.displayName}
                                onChange={handleChange}
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="reg-companyName" className={styles.label}>{t('companyName')}</label>
                            <input
                                id="reg-companyName"
                                type="text"
                                name="companyName"
                                className={styles.input}
                                placeholder={t('companyPlaceholder')}
                                value={form.companyName}
                                onChange={handleChange}
                                required
                            />
                        </div>
                    </div>

                    <div className={styles.fieldGroup}>
                        <div>
                            <label htmlFor="reg-phone" className={styles.label}>{t('phone')}</label>
                            <input
                                id="reg-phone"
                                type="tel"
                                name="phone"
                                className={styles.input}
                                placeholder={t('phonePlaceholder')}
                                value={form.phone}
                                onChange={handleChange}
                            />
                        </div>
                        <div>
                            <label htmlFor="reg-city" className={styles.label}>{t('city')}</label>
                            <input
                                id="reg-city"
                                type="text"
                                name="city"
                                className={styles.input}
                                placeholder={t('cityPlaceholder')}
                                value={form.city}
                                onChange={handleChange}
                            />
                        </div>
                    </div>

                    {error && (
                        <div className={styles.error} role="alert">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className={styles.button}
                        disabled={loading || !form.email || !form.password || !form.displayName || !form.companyName}
                    >
                        {loading && <span className={styles.spinner} />}
                        {loading ? t('submitting') : t('submit')}
                    </button>

                    <p className={styles.loginLink}>
                        {t('alreadyRegistered')}{' '}
                        <a href={process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3000'}>
                            {t('login')}
                        </a>
                    </p>
                </form>
            </div>
        </div>
    );
}
