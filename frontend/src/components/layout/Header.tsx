import Link from 'next/link';
import Image from 'next/image';
import { IconSearch } from '@/components/icons';
import styles from './Header.module.css';

export function Header() {
    return (
        <header className={styles.header}>
            <div className={`container ${styles.inner}`}>
                <Link href="/" className={styles.logo}>
                    <Image
                        src="/logo.png"
                        alt="WIZICO Events"
                        width={28}
                        height={28}
                        priority
                    />
                    <span className={styles.logoText}>WIZICO Events</span>
                </Link>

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
