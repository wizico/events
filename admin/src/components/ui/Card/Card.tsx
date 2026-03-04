import React from 'react';
import styles from './Card.module.css';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
    noPadding?: boolean;
    clickable?: boolean;
    glow?: boolean;
}

export function Card({
    noPadding,
    clickable,
    glow,
    children,
    className,
    ...props
}: CardProps) {
    const cls = [
        styles.card,
        noPadding ? styles.noPadding : '',
        clickable ? styles.clickable : '',
        glow ? styles.glow : '',
        className || '',
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <div className={cls} {...props}>
            {children}
        </div>
    );
}
