'use client';

import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import styles from './Footer.module.css';

export function Footer() {
    const t = useTranslations('common.footer');

    return (
        <footer className={styles.footer}>
            <div className={`container ${styles.inner}`}>
                <div className={styles.grid}>
                    <div className={styles.brand}>
                        <span className={styles.logoText}>WIZICO Events</span>
                        <p className={styles.tagline}>
                            {t('platform')}
                        </p>
                    </div>

                    <div className={styles.linkGroup}>
                        <h4 className={styles.linkTitle}>{t('platform')}</h4>
                        <Link href="/" className={styles.link}>{t('catalog')}</Link>
                        <Link href="/about" className={styles.link}>{t('about')}</Link>
                    </div>

                    <div className={styles.linkGroup}>
                        <h4 className={styles.linkTitle}>{t('support')}</h4>
                        <a href="mailto:support@wizico.events" className={styles.link}>
                            {t('contacts')}
                        </a>
                    </div>

                    <div className={styles.linkGroup}>
                        <h4 className={styles.linkTitle}>{t('legal')}</h4>
                        <Link href="/terms" className={styles.link}>{t('terms')}</Link>
                        <Link href="/privacy" className={styles.link}>{t('privacy')}</Link>
                    </div>
                </div>

                <div className={styles.bottom}>
                    <p className={styles.copyright}>
                        {t('copyright', { year: new Date().getFullYear() })}
                    </p>
                </div>
            </div>
        </footer>
    );
}
