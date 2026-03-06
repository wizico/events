import Link from 'next/link';
import styles from './Footer.module.css';

export function Footer() {
    return (
        <footer className={styles.footer}>
            <div className={`container ${styles.inner}`}>
                <div className={styles.grid}>
                    <div className={styles.brand}>
                        <span className={styles.logoText}>SolanaTickets</span>
                        <p className={styles.tagline}>
                            NFT-билеты с защитой от подделок
                        </p>
                    </div>

                    <div className={styles.linkGroup}>
                        <h4 className={styles.linkTitle}>Платформа</h4>
                        <Link href="/" className={styles.link}>Афиша</Link>
                        <Link href="/about" className={styles.link}>О платформе</Link>
                    </div>

                    <div className={styles.linkGroup}>
                        <h4 className={styles.linkTitle}>Поддержка</h4>
                        <a href="mailto:support@solanatickets.com" className={styles.link}>
                            Написать нам
                        </a>
                    </div>

                    <div className={styles.linkGroup}>
                        <h4 className={styles.linkTitle}>Правовая информация</h4>
                        <Link href="/terms" className={styles.link}>Условия использования</Link>
                        <Link href="/privacy" className={styles.link}>Политика конфиденциальности</Link>
                    </div>
                </div>

                <div className={styles.bottom}>
                    <p className={styles.copyright}>
                        &copy; {new Date().getFullYear()} SolanaTickets. Все права защищены.
                    </p>
                    <div className={styles.powered}>
                        <span>Powered by</span>
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="var(--color-solana)"
                            aria-hidden="true"
                        >
                            <circle cx="12" cy="12" r="10" />
                        </svg>
                        <span>Solana</span>
                    </div>
                </div>
            </div>
        </footer>
    );
}
