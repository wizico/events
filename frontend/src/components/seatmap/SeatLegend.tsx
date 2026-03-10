import React from 'react';
import styles from './Seatmap.module.css';

export default function SeatLegend() {
    return (
        <div className={styles.legend}>
            <div className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.legendAvailable}`} />{' '}
                Свободно
            </div>
            <div className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.legendSelected}`} />{' '}
                Выбрано
            </div>
            <div className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.legendLocked}`} />{' '}
                Занято
            </div>
            <div className={styles.legendItem}>
                <span className={`${styles.legendDot} ${styles.legendSold}`} />{' '}
                Продано
            </div>
        </div>
    );
}
