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
import { ToastProvider } from '@/components/ui/Toast';
import styles from '@/app/layout.module.css';

import '@solana/wallet-adapter-react-ui/styles.css';

const NAV_ITEMS = [
    { href: '/', icon: '🎯', label: 'Мероприятия' },
    { href: '/settings', icon: '⚙️', label: 'Настройки' },
];

function Sidebar() {
    const pathname = usePathname();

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
                <div className={styles.network}>
                    <span className={styles.networkDot} />
                    Devnet
                </div>
            </div>
        </aside>
    );
}

function Header() {
    return (
        <header className={styles.header}>
            <WalletMultiButton
                style={{
                    background: 'linear-gradient(135deg, #7C3AED, #9945FF)',
                    borderRadius: '9999px',
                    fontSize: '0.875rem',
                    height: '40px',
                }}
            />
        </header>
    );
}

export function AppShell({ children }: { children: React.ReactNode }) {
    const ws = useMemo(() => getWallets(), []);

    return (
        <ConnectionProvider endpoint={endpoint}>
            <WalletProvider wallets={ws} autoConnect>
                <WalletModalProvider>
                    <ToastProvider>
                        <div className={styles.layout}>
                            <Sidebar />
                            <div className={styles.main}>
                                <Header />
                                <main className={styles.content}>{children}</main>
                            </div>
                        </div>
                    </ToastProvider>
                </WalletModalProvider>
            </WalletProvider>
        </ConnectionProvider>
    );
}
