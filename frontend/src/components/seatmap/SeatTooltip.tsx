'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import styles from './Seatmap.module.css';

interface SeatTooltipProps {
    visible: boolean;
    x: number;
    y: number;
    sectionName: string;
    rowLabel: string;
    seatLabel: string;
    price?: string;
}

export default function SeatTooltip({
    visible,
    x,
    y,
    sectionName,
    rowLabel,
    seatLabel,
    price,
}: SeatTooltipProps) {
    const t = useTranslations('seatmap.tooltip');

    if (!visible) return null;

    return (
        <div className={styles.tooltip} style={{ left: x, top: y }}>
            <div className={styles.tooltipSection}>{sectionName}</div>
            <div className={styles.tooltipSeat}>
                {t('row')} {rowLabel}, {t('seat')} {seatLabel}
            </div>
            {price && <div className={styles.tooltipPrice}>{price}</div>}
        </div>
    );
}
