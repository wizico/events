'use client';

import { usePathname, Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import styles from './layout.module.css';

export default function MyLayout({ children }: { children: React.ReactNode }) {
    const t = useTranslations('my.nav');
    const pathname = usePathname();

    const navItems = [
        {
            href: '/my/tickets' as const,
            label: t('tickets'),
            icon: (
                <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
                    <path d="M13 5v2" /><path d="M13 17v2" /><path d="M13 11v2" />
                </svg>
            ),
        },
        {
            href: '/my/orders' as const,
            label: t('orders'),
            icon: (
                <svg className={styles.navIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z" />
                    <path d="M15 3v4a2 2 0 0 0 2 2h4" />
                </svg>
            ),
        },
    ];

    return (
        <div className={styles.cabinetLayout}>
            <aside className={styles.sidebar}>
                <nav className={styles.sidebarNav}>
                    {navItems.map((item) => {
                        const isActive = pathname.startsWith(item.href);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
                                aria-current={isActive ? 'page' : undefined}
                            >
                                {item.icon}
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>
            </aside>
            <section className={styles.content}>
                {children}
            </section>
        </div>
    );
}
