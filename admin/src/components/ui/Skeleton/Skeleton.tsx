'use client';

import React from 'react';
import styles from './Skeleton.module.css';

interface SkeletonProps {
    width?: string;
    height?: string;
    borderRadius?: string;
    className?: string;
}

export function Skeleton({
    width = '100%',
    height = '1rem',
    borderRadius,
    className,
}: SkeletonProps) {
    return (
        <div
            className={`${styles.skeleton} ${className || ''}`}
            style={{ width, height, borderRadius }}
            aria-hidden="true"
        />
    );
}

/* Preset skeleton layouts */

export function SkeletonCard() {
    return (
        <div className={styles.card}>
            <div className={styles.cardHeader}>
                <Skeleton width="60%" height="1.25rem" />
                <Skeleton width="4rem" height="1.5rem" borderRadius="var(--radius-full)" />
            </div>
            <div className={styles.cardMeta}>
                <Skeleton width="40%" height="0.875rem" />
                <Skeleton width="30%" height="0.875rem" />
            </div>
            <div className={styles.cardStats}>
                <Skeleton width="5rem" height="3.5rem" borderRadius="var(--radius-md)" />
                <Skeleton width="5rem" height="3.5rem" borderRadius="var(--radius-md)" />
                <Skeleton width="5rem" height="3.5rem" borderRadius="var(--radius-md)" />
            </div>
            <Skeleton width="100%" height="1px" />
            <div className={styles.cardFooter}>
                <Skeleton width="4rem" height="1.5rem" borderRadius="var(--radius-full)" />
                <Skeleton width="6rem" height="2rem" borderRadius="var(--radius-md)" />
            </div>
        </div>
    );
}

export function SkeletonDetail() {
    return (
        <div className={styles.detail}>
            <Skeleton width="8rem" height="0.875rem" />
            <div className={styles.detailHeader}>
                <Skeleton width="50%" height="2rem" />
                <Skeleton width="10rem" height="2.5rem" borderRadius="var(--radius-md)" />
            </div>
            <div className={styles.detailStats}>
                <Skeleton height="5rem" borderRadius="var(--radius-lg)" />
                <Skeleton height="5rem" borderRadius="var(--radius-lg)" />
                <Skeleton height="5rem" borderRadius="var(--radius-lg)" />
            </div>
            <Skeleton width="10rem" height="1.25rem" />
            <div className={styles.detailCards}>
                <Skeleton height="10rem" borderRadius="var(--radius-lg)" />
                <Skeleton height="10rem" borderRadius="var(--radius-lg)" />
            </div>
        </div>
    );
}

export function SkeletonForm() {
    return (
        <div className={styles.formSkeleton}>
            <Skeleton width="8rem" height="0.875rem" />
            <Skeleton height="12rem" borderRadius="var(--radius-lg)" />
        </div>
    );
}
