import React from 'react';
import styles from './Seatmap.module.css';

interface ZoomPanControlsProps {
    onZoomIn: () => void;
    onZoomOut: () => void;
    onReset: () => void;
}

export default function ZoomPanControls({
    onZoomIn,
    onZoomOut,
    onReset,
}: ZoomPanControlsProps) {
    return (
        <div className={styles.zoomControls}>
            <button className={styles.zoomBtn} onClick={onZoomIn} title="Приблизить">
                +
            </button>
            <button className={styles.zoomBtn} onClick={onZoomOut} title="Отдалить">
                −
            </button>
            <button className={styles.zoomBtn} onClick={onReset} title="Сбросить">
                ↺
            </button>
        </div>
    );
}
