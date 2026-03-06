import styles from './Badge.module.css';

export type BadgeVariant =
    | 'default'
    | 'active'
    | 'draft'
    | 'completed'
    | 'cancelled'
    | 'pending'
    | 'paid'
    | 'minting'
    | 'sold'
    | 'success'
    | 'error'
    | 'warning'
    | 'info';

interface BadgeProps {
    variant?: BadgeVariant;
    children: React.ReactNode;
    className?: string;
}

export function Badge({
    variant = 'default',
    children,
    className,
}: BadgeProps) {
    return (
        <span
            className={[styles.badge, styles[variant], className ?? '']
                .filter(Boolean)
                .join(' ')}
        >
            {children}
        </span>
    );
}
