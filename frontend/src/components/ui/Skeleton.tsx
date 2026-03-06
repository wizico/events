import styles from './Skeleton.module.css';

interface SkeletonProps {
    width?: string | number;
    height?: string | number;
    borderRadius?: string;
    className?: string;
}

export function Skeleton({
    width = '100%',
    height = '1em',
    borderRadius,
    className,
}: SkeletonProps) {
    return (
        <div
            className={[styles.skeleton, className ?? ''].filter(Boolean).join(' ')}
            style={{
                width: typeof width === 'number' ? `${width}px` : width,
                height: typeof height === 'number' ? `${height}px` : height,
                borderRadius: borderRadius ?? 'var(--radius-md)',
            }}
            aria-hidden="true"
        />
    );
}
