'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import styles from './Seatmap.module.css';

export default function SeatLegend() {
    const t = useTranslations('seatmap.legend');

    return (
        <div className={styles.legend}>
            <div className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.legendAvailable}`} />{' '}
                {t('available')}
            </div>
            <div className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.legendSelected}`} />{' '}
                {t('selected')}
            </div>
            <div className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.legendLocked}`} />{' '}
                {t('locked')}
            </div>
            <div className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.legendSold}`} />{' '}
                {t('sold')}
            </div>
        </div>
    );
}
