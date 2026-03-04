import React from 'react';
import { Button } from '@/components/ui/Button';
import styles from './ErrorState.module.css';

interface ErrorStateProps {
    message?: string;
    onRetry?: () => void;
}

export function ErrorState({
    message = 'Произошла ошибка при загрузке данных',
    onRetry,
}: ErrorStateProps) {
    return (
        <div className={styles.root} role="alert">
            <span className={styles.icon}>⚠️</span>
            <p className={styles.message}>{message}</p>
            {onRetry && (
                <Button variant="secondary" size="sm" onClick={onRetry}>
                    🔄 Повторить
                </Button>
            )}
        </div>
    );
}
