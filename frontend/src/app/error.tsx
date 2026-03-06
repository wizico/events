'use client';

import { useEffect } from 'react';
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
    useEffect(() => {
        console.error('Global error:', error);
    }, [error]);

    return (
        <div className={styles.page}>
            <div className={styles.content}>
                <IconAlertCircle />
                <h2 className={styles.title}>Что-то пошло не так</h2>
                <p className={styles.text}>
                    Произошла непредвиденная ошибка. Попробуйте обновить страницу.
                </p>
                <Button variant="primary" size="md" onClick={reset}>
                    Попробовать снова
                </Button>
            </div>
        </div>
    );
}
