'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { IconAlertCircle } from '@/components/icons';
import styles from './error.module.css';

export default function Error({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    const t = useTranslations('common.errors');

    useEffect(() => {
        console.error('Global error:', error);
    }, [error]);

    return (
        <div className={styles.page}>
            <div className={styles.content}>
                <IconAlertCircle />
                <h2 className={styles.title}>{t('somethingWrong')}</h2>
                <p className={styles.text}>
                    {t('notFoundDescription')}
                </p>
                <Button variant="primary" size="md" onClick={reset}>
                    {t('tryAgain')}
                </Button>
            </div>
        </div>
    );
}
