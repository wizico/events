'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { BuyerLoginModal } from '@/components/auth/BuyerLoginModal';
import { getSessionCookie } from '@/lib/auth';
import styles from './Header.module.css';

export function Header() {
    const [hasSession, setHasSession] = useState(false);
    const [showLogin, setShowLogin] = useState(false);
    const pathname = usePathname();

    useEffect(() => {
        const jwt = getSessionCookie();
        setHasSession(!!jwt);
    }, [pathname]);

    return (
        <>
            <header className={styles.header}>
                <div className={`container ${styles.inner}`}>
                    {/* Logo */}
                    <Link href="/" className={styles.logo}>
                        <Image
                            src="/logo.png"
                            alt="WIZICO Events"
                            width={24}
                            height={24}
                            priority
                        />
                        <span className={styles.logoText}>WIZICO Events</span>
                    </Link>

                    {/* Navigation */}
                    <nav className={styles.nav} aria-label="Основная навигация">
                        <Link href="/" className={styles.navLink}>
                            Афиша
                        </Link>
                        <Link href="/about" className={styles.navLink}>
                            О платформе
                        </Link>
                        <Link href="/register" className={styles.navLink}>
                            Для организаторов
                        </Link>
                    </nav>

                    {/* Right section: search + auth */}
                    <div className={styles.actions}>
                        {/* Search */}
                        <div className={styles.search}>
                            <svg className={styles.searchIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="11" cy="11" r="8" />
                                <path d="M21 21l-4.35-4.35" />
                            </svg>
                            <input
                                type="search"
                                placeholder="Поиск мероприятий..."
                                className={styles.searchInput}
                                aria-label="Поиск мероприятий"
                            />
                        </div>

                        {/* Divider */}
                        <div className={styles.divider} />

                        {/* Auth button */}
                        {hasSession ? (
                            <Link href="/my/tickets" className={styles.cabinetLink} id="cabinet-link">
                                <svg className={styles.btnIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
                                    <path d="M13 5v2" /><path d="M13 17v2" /><path d="M13 11v2" />
                                </svg>
                                <span className={styles.cabinetLabel}>Мои билеты</span>
                            </Link>
                        ) : (
                            <button
                                className={styles.loginBtn}
                                onClick={() => setShowLogin(true)}
                                id="login-btn"
                            >
                                <svg className={styles.btnIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                                    <circle cx="12" cy="7" r="4" />
                                </svg>
                                <span className={styles.cabinetLabel}>Войти</span>
                            </button>
                        )}
                    </div>
                </div>
            </header>

            {showLogin && <BuyerLoginModal onClose={() => setShowLogin(false)} />}
        </>
    );
}
