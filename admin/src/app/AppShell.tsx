'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AuthProvider, useAuth } from '@/lib/AuthProvider';
import { ToastProvider } from '@/components/ui/Toast';
import styles from '@/app/layout.module.css';

const NAV_ITEMS = [
    { href: '/', icon: '🎯', label: 'Мероприятия' },
    { href: '/venues', icon: '🏛', label: 'Залы' },
    { href: '/settings', icon: '⚙️', label: 'Настройки' },
];

function Sidebar() {
    const pathname = usePathname();
    const { user } = useAuth();

    return (
        <aside className={styles.sidebar}>
            <div className={styles.sidebarHeader}>
                <div className={styles.logo}>
                    <div className={styles.logoIcon}>🎫</div>
                    <span>WIZICO Events</span>
                </div>
            </div>

            <nav className={styles.nav}>
                {NAV_ITEMS.map((item) => {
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
    const { isAuthenticated, isLoading, error, login } = useAuth();
    const [mounted, setMounted] = React.useState(false);
    const [email, setEmail] = React.useState('');
    const [password, setPassword] = React.useState('');

    React.useEffect(() => setMounted(true), []);

    if (!mounted) {
        return (
            <div className={styles.authGate}>
                <div className={styles.authCard}>
                    <div className={styles.authIcon}>🎫</div>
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
                    <div className={styles.authIcon}>🎫</div>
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
                                    ⚠️ {error}
                                </p>
                            )}
                        </form>
                    )}
                </div>
            </div>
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
