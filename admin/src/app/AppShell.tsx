'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { AuthProvider, useAuth } from '@/lib/AuthProvider';
import { ToastProvider } from '@/components/ui/Toast';
import styles from '@/app/layout.module.css';

const IconCalendar = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
    </svg>
);

const IconBuilding = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 21h18" /><path d="M5 21V7l8-4v18" /><path d="M19 21V11l-6-4" /><path d="M9 9v.01" /><path d="M9 12v.01" /><path d="M9 15v.01" /><path d="M9 18v.01" />
    </svg>
);

const IconSettings = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
    </svg>
);

const IconReceipt = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
        <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
        <path d="M12 17.5v-11" />
    </svg>
);

const IconWallet = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
        <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
        <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
    </svg>
);

const NAV_ITEMS: { href: string; icon: React.ReactNode; label: string; adminOnly?: boolean }[] = [
    { href: '/', icon: <IconCalendar />, label: 'Мероприятия' },
    { href: '/venues', icon: <IconBuilding />, label: 'Залы' },
    { href: '/orders', icon: <IconReceipt />, label: 'Заказы' },
    { href: '/settlements', icon: <IconWallet />, label: 'Выплаты', adminOnly: true },
    { href: '/settings', icon: <IconSettings />, label: 'Настройки' },
];

function Sidebar() {
    const pathname = usePathname();
    const { user } = useAuth();

    return (
        <aside className={styles.sidebar}>
            <div className={styles.sidebarHeader}>
                <div className={styles.logo}>
                    <div className={styles.logoIcon}><Image src="/logo.png" alt="WIZICO" width={28} height={28} /></div>
                    <span>WIZICO Events</span>
                </div>
            </div>

            <nav className={styles.nav}>
                {NAV_ITEMS
                    .filter((item) => !item.adminOnly || user?.role === 'admin')
                    .map((item) => {
                    const isActive = item.href === '/'
                        ? pathname === '/'
                        : pathname.startsWith(item.href);

                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={`${styles.navLink} ${isActive ? styles.active : ''}`}
                        >
                            <span className={styles.navIcon}>{item.icon}</span>
                            {item.label}
                        </Link>
                    );
                })}
            </nav>

            <div className={styles.sidebarFooter}>
                {user && (
                    <div className={styles.userInfo}>
                        👤 {user.email}
                    </div>
                )}
            </div>
        </aside>
    );
}

function Header() {
    const { logout, user } = useAuth();

    return (
        <header className={styles.header}>
            <div className={styles.headerActions}>
                {user && (
                    <>
                        <span className={styles.userName}>{user.displayName || user.email}</span>
                        <span className={styles.roleBadge}>{user.role}</span>
                    </>
                )}
                <button
                    className={styles.logoutBtn}
                    onClick={logout}
                    title="Выйти"
                >
                    🚪
                </button>
            </div>
        </header>
    );
}

/** Auth gate — shows email/password form when not authenticated */
function AuthGate({ children }: { children: React.ReactNode }) {
    const { isAuthenticated, isLoading, error, login, user, logout } = useAuth();
    const [mounted, setMounted] = React.useState(false);
    const [email, setEmail] = React.useState('');
    const [password, setPassword] = React.useState('');

    React.useEffect(() => setMounted(true), []);

    if (!mounted) {
        return (
            <div className={styles.authGate}>
                <div className={styles.authCard}>
                    <div className={styles.authIcon}><Image src="/logo.png" alt="WIZICO" width={40} height={40} /></div>
                    <h1 className={styles.authTitle}>WIZICO Events</h1>
                    <p className={styles.authSubtitle}>Панель организатора мероприятий</p>
                    <div className={styles.authLoading}>
                        <div className={styles.authSpinner} />
                    </div>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        const handleSubmit = (e: React.FormEvent) => {
            e.preventDefault();
            login(email, password);
        };

        return (
            <div className={styles.authGate}>
                <div className={styles.authCard}>
                    <div className={styles.authIcon}><Image src="/logo.png" alt="WIZICO" width={40} height={40} /></div>
                    <h1 className={styles.authTitle}>WIZICO Events</h1>
                    <p className={styles.authSubtitle}>Панель организатора мероприятий</p>

                    {isLoading ? (
                        <div className={styles.authLoading}>
                            <div className={styles.authSpinner} />
                            <p>Авторизация...</p>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className={styles.authForm}>
                            <input
                                id="auth-email"
                                type="email"
                                className={styles.authInput}
                                placeholder="Email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoComplete="email"
                            />
                            <input
                                id="auth-password"
                                type="password"
                                className={styles.authInput}
                                placeholder="Пароль"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoComplete="current-password"
                                minLength={8}
                            />
                            <button
                                type="submit"
                                className={styles.authButton}
                                disabled={!email || !password}
                            >
                                Войти
                            </button>
                            {error && (
                                <p className={styles.authError} role="alert">
                                    {error}
                                </p>
                            )}
                        </form>
                    )}
                </div>
            </div>
        );
    }

    // Show email verification warning for unverified organizers
    if (user && !user.emailVerified) {
        return (
            <>
                <div className={styles.verifyBanner}>
                    <span>
                        Подтвердите email <strong>{user.email}</strong> и перезайдите в аккаунт.
                    </span>
                    <button onClick={logout} className={styles.verifyBannerBtn}>
                        Перезайти →
                    </button>
                </div>
                {children}
            </>
        );
    }

    return <>{children}</>;
}

/** Main layout with auth-gated content */
function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
    return (
        <AuthGate>
            <div className={styles.layout}>
                <Sidebar />
                <div className={styles.main}>
                    <Header />
                    <main className={styles.content}>{children}</main>
                </div>
            </div>
        </AuthGate>
    );
}

export function AppShell({ children }: { children: React.ReactNode }) {
    return (
        <ToastProvider>
            <AuthProvider>
                <AuthenticatedLayout>{children}</AuthenticatedLayout>
            </AuthProvider>
        </ToastProvider>
    );
}
