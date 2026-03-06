import styles from './Button.module.css';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'lg';
    loading?: boolean;
    fullWidth?: boolean;
    children: React.ReactNode;
}

export function Button({
    variant = 'primary',
    size = 'md',
    loading = false,
    fullWidth = false,
    disabled,
    children,
    className,
    ...props
}: ButtonProps) {
    return (
        <button
            className={[
                styles.button,
                styles[variant],
                styles[size],
                fullWidth ? styles.fullWidth : '',
                loading ? styles.loading : '',
                className ?? '',
            ]
                .filter(Boolean)
                .join(' ')}
            disabled={disabled || loading}
            {...props}
        >
            {loading && <span className={styles.spinner} aria-hidden="true" />}
            <span className={loading ? styles.labelDim : ''}>{children}</span>
        </button>
    );
}
