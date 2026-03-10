import React from 'react';
import styles from './Badge.module.css';

type BadgeVariant =
    | 'draft' | 'active' | 'completed' | 'cancelled'
    | 'pending' | 'approved' | 'minting' | 'used' | 'revoked'
    | 'valid' | 'invalid'
    | 'refunded' | 'paid' | 'failed' | 'expired';

interface BadgeProps {
    variant: BadgeVariant;
    children?: React.ReactNode;
    dot?: boolean;
}

export function Badge({ variant, children, dot = true }: BadgeProps) {
    return (
        <span className={`${styles.badge} ${styles[variant]}`}>
            {dot && <span className={styles.dot} />}
            {children || variant}
        </span>
    );
}
