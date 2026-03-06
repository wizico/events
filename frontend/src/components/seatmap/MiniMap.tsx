import React from 'react';
import type { VenueLayoutDto } from '@/lib/types';
import styles from './Seatmap.module.css';

interface MiniMapProps {
    layout: VenueLayoutDto;
    width: number;
    height: number;
    viewBox: { x: number; y: number; w: number; h: number };
}

export default function MiniMap({ layout, width, height, viewBox }: MiniMapProps) {
    return (
        <div className={styles.minimap}>
            <svg
                className={styles.minimapSvg}
                viewBox={`0 0 ${width} ${height}`}
                preserveAspectRatio="xMidYMid meet"
            >
                {/* Simplified seat dots */}
                {layout.sections.map((section) =>
                    section.rows.map((row) =>
                        row.seats.map((seat) => (
                            <circle
                                key={`${section.id}-${row.label}-${seat.label}`}
                                cx={seat.x}
                                cy={seat.y}
                                r={2}
                                fill={section.color}
                                opacity={0.6}
                            />
                        )),
                    ),
                )}
                {/* Viewport indicator */}
                <rect
                    className={styles.minimapViewport}
                    x={viewBox.x}
                    y={viewBox.y}
                    width={viewBox.w}
                    height={viewBox.h}
                />
            </svg>
        </div>
    );
}
