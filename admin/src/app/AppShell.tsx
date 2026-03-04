'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    ConnectionProvider,
    WalletProvider,
} from '@solana/wallet-adapter-react';
import { WalletModalProvider, WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { endpoint, getWallets } from '@/lib/wallet';
import { AuthProvider, useAuth } from '@/lib/AuthProvider';
import { ToastProvider } from '@/components/ui/Toast';
import styles from '@/app/layout.module.css';

import '@solana/wallet-adapter-react-ui/styles.css';

const NAV_ITEMS = [
    { href: '/', icon: '🎯', label: 'Мероприятия' },
    { href: '/settings', icon: '⚙️', label: 'Настройки' },
];

function Sidebar() {
    const pathname = usePathname();
    const { wallet } = useAuth();

    return (
        <aside className={styles.sidebar}>
            <div className={styles.sidebarHeader}>
                <div className={styles.logo}>
                    <div className={styles.logoIcon}>🎫</div>
                    <span>Ticketing</span>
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
                {wallet && (
                    <div className={styles.walletInfo}>
                        🔑 {wallet.slice(0, 4)}...{wallet.slice(-4)}
                    </div>
                )}
                <div className={styles.network}>
                    <span className={styles.networkDot} />
                    Devnet
                </div>
            </div>
        </aside>
    );
}

function Header() {
    const { logout, isAuthenticated } = useAuth();

    return (
        <header className={styles.header}>
            <div className={styles.headerActions}>
                <WalletMultiButton
                    style={{
                        background: 'linear-gradient(135deg, #7C3AED, #9945FF)',
                        borderRadius: '9999px',
                        fontSize: '0.875rem',
                        height: '40px',
                    }}
                />
                {isAuthenticated && (
                    <button
                        className={styles.logoutBtn}
                        onClick={logout}
                        title="Выйти"
                    >
                        🚪
                    </button>
                )}
            </div>
        </header>
    );
}

/** Auth gate — shows connect wallet screen when not authenticated */
function AuthGate({ children }: { children: React.ReactNode }) {
    const { isAuthenticated, isLoading, error } = useAuth();
    const [mounted, setMounted] = React.useState(false);

    React.useEffect(() => setMounted(true), []);

    // Prevent SSR hydration mismatch — WalletMultiButton renders differently on server
    if (!mounted) {
        return (
            <div className={styles.authGate}>
                <div className={styles.authCard}>
                    <div className={styles.authIcon}>🎫</div>
                    <h1 className={styles.authTitle}>Solana Ticketing</h1>
                    <p className={styles.authSubtitle}>Панель организатора мероприятий</p>
                    <div className={styles.authLoading}>
                        <div className={styles.authSpinner} />
                    </div>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return (
            <div className={styles.authGate}>
                <div className={styles.authCard}>
                    <div className={styles.authIcon}>🎫</div>
                    <h1 className={styles.authTitle}>Solana Ticketing</h1>
                    <p className={styles.authSubtitle}>Панель организатора мероприятий</p>

                    {isLoading ? (
                        <div className={styles.authLoading}>
                            <div className={styles.authSpinner} />
                            <p>Авторизация...</p>
                        </div>
                    ) : (
                        <>
                            <WalletMultiButton
                                style={{
                                    background: 'linear-gradient(135deg, #7C3AED, #9945FF)',
                                    borderRadius: '12px',
                                    fontSize: '1rem',
                                    height: '48px',
                                    width: '100%',
                                    justifyContent: 'center',
                                }}
                            />
                            {error && (
                                <p className={styles.authError} role="alert">
                                    ⚠️ {error}
                                </p>
                            )}
                            <p className={styles.authHint}>
                                Подключите Phantom или Solflare для входа
                            </p>
                        </>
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
    const ws = useMemo(() => getWallets(), []);

    return (
        <ConnectionProvider endpoint={endpoint}>
            <WalletProvider wallets={ws} autoConnect>
                <WalletModalProvider>
                    <ToastProvider>
                        <AuthProvider>
                            <AuthenticatedLayout>{children}</AuthenticatedLayout>
                        </AuthProvider>
                    </ToastProvider>
                </WalletModalProvider>
            </WalletProvider>
        </ConnectionProvider>
    );
}
