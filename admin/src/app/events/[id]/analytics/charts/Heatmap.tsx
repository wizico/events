'use client';

import React, { useMemo, useState, useCallback } from 'react';
import styles from '../page.module.css';

interface HeatmapCell {
    bucket: number;
    timeLabel: string;
    count: number;
}

interface HeatmapProps {
    readonly data: readonly HeatmapCell[];
}

/**
 * M4: Extracted from page.tsx to prevent full-page re-renders on hover.
 * M5: Colors are memoized via useMemo.
 * S6848: Using button role + keyboard support for a11y.
 */
export default function Heatmap({ data }: Readonly<HeatmapProps>) {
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

    const handleFocus = useCallback((bucket: number) => () => setHoveredCell(bucket), []);
    const handleBlur = useCallback(() => setHoveredCell(null), []);

    if (data.length === 0) return null;

    return (
        <div className={styles.heatmapGrid} role="group" aria-label="Heatmap входов">
            {data.map((cell) => (
                <button
                    type="button"
                    key={cell.bucket}
                    className={styles.heatmapCell}
                    style={{
                        background: colors.get(cell.bucket),
                        '--intensity': Math.round((cell.count / maxCount) * 100),
                    } as React.CSSProperties}
                    onMouseEnter={handleFocus(cell.bucket)}
                    onMouseLeave={handleBlur}
                    onFocus={handleFocus(cell.bucket)}
                    onBlur={handleBlur}
                    aria-label={`${cell.timeLabel}: ${cell.count} входов`}
                >
                    {hoveredCell === cell.bucket && (
                        <span className={styles.heatmapTooltip}>
                            {cell.timeLabel}: {cell.count} входов
                        </span>
                    )}
                </button>
            ))}
        </div>
    );
}
