'use client';

import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import styles from './not-found.module.css';

export default function NotFound() {
    const t = useTranslations('common.errors');

    return (
        <div className={styles.page}>
            <div className={styles.content}>
                <span className={styles.code}>404</span>
                <h1 className={styles.title}>{t('notFound')}</h1>
                <p className={styles.text}>
                    {t('notFoundDescription')}
                </p>
                <Link href="/" className={styles.backLink}>
                    ← {t('backHome')}
                </Link>
            </div>
        </div>
    );
}
