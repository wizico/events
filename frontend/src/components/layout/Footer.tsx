import Link from 'next/link';
import styles from './Footer.module.css';

export function Footer() {
    return (
        <footer className={styles.footer}>
            <div className={`container ${styles.inner}`}>
                <div className={styles.grid}>
                    <div className={styles.brand}>
                        <span className={styles.logoText}>WIZICO Events</span>
                        <p className={styles.tagline}>
                            Цифровые билеты с защитой от подделок
                        </p>
                    </div>

                    <div className={styles.linkGroup}>
                        <h4 className={styles.linkTitle}>Платформа</h4>
                        <Link href="/" className={styles.link}>Афиша</Link>
                        <Link href="/about" className={styles.link}>О платформе</Link>
                    </div>

                    <div className={styles.linkGroup}>
                        <h4 className={styles.linkTitle}>Поддержка</h4>
                        <a href="mailto:support@wizico.events" className={styles.link}>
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
                        &copy; {new Date().getFullYear()} WIZICO Events. Все права защищены.
                    </p>
                </div>
            </div>
        </footer>
    );
}
