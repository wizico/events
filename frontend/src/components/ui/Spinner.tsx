import styles from './Spinner.module.css';

interface SpinnerProps {
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}

const sizeMap = { sm: 16, md: 24, lg: 32 } as const;

export function Spinner({ size = 'md', className }: SpinnerProps) {
    const px = sizeMap[size];
    return (
        <div
            className={[styles.spinner, className ?? ''].filter(Boolean).join(' ')}
            style={{ width: px, height: px }}
            role="status"
            aria-label="Загрузка"
        >
            <span className="sr-only">Загрузка...</span>
        </div>
    );
}
