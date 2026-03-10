'use client';

import React, { useMemo, useState } from 'react';
import styles from '../page.module.css';

interface HeatmapCell {
    bucket: number;
    timeLabel: string;
    count: number;
}

interface HeatmapProps {
    data: HeatmapCell[];
}

/**
 * M4: Extracted from page.tsx to prevent full-page re-renders on hover.
 * M5: Colors are memoized via useMemo.
 */
export default function Heatmap({ data }: HeatmapProps) {
    const [hoveredCell, setHoveredCell] = useState<number | null>(null);

    const { maxCount, colors } = useMemo(() => {
        const max = Math.max(1, ...data.map(h => h.count));
        const colorMap = new Map<number, string>();
        for (const cell of data) {
            const intensity = cell.count / max;
            const lightness = 95 - intensity * 50;
            colorMap.set(cell.bucket, `hsl(262, 83%, ${lightness}%)`);
        }
        return { maxCount: max, colors: colorMap };
    }, [data]);

    if (data.length === 0) return null;

    return (
        <div className={styles.heatmapGrid}>
            {data.map((cell) => (
                <div
                    key={cell.bucket}
                    className={styles.heatmapCell}
                    style={{
                        background: colors.get(cell.bucket),
                        '--intensity': Math.round((cell.count / maxCount) * 100),
                    } as React.CSSProperties}
                    onMouseEnter={() => setHoveredCell(cell.bucket)}
                    onMouseLeave={() => setHoveredCell(null)}
                >
                    {hoveredCell === cell.bucket && (
                        <div className={styles.heatmapTooltip}>
                            {cell.timeLabel}: {cell.count} входов
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}
