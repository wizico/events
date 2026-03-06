import Link from 'next/link';
import { IconSearch } from '@/components/icons';
import styles from './Header.module.css';

export function Header() {
    return (
        <header className={styles.header}>
            <div className={`container ${styles.inner}`}>
                <Link href="/" className={styles.logo}>
                    <svg
                        width="28"
                        height="28"
                        viewBox="0 0 28 28"
                        fill="none"
                        aria-hidden="true"
                    >
                        <rect width="28" height="28" rx="8" fill="var(--color-primary)" />
                        <path
                            d="M8 14l4 4 8-8"
                            stroke="#fff"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                    <span className={styles.logoText}>SolanaTickets</span>
                </Link>

                <nav className={styles.nav} aria-label="Основная навигация">
                    <Link href="/" className={styles.navLink}>
                        Афиша
                    </Link>
                    <Link href="/about" className={styles.navLink}>
                        О платформе
                    </Link>
                </nav>

                <div className={styles.actions}>
                    <div className={styles.search}>
                        <IconSearch />
                        <input
                            type="search"
                            placeholder="Поиск мероприятий..."
                            className={styles.searchInput}
                            aria-label="Поиск мероприятий"
                        />
                    </div>
                </div>
            </div>
        </header>
    );
}
