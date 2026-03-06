import React from 'react';
import type { SeatStatus } from '@/lib/types';
import styles from './Seatmap.module.css';

const STATUS_CLASS: Record<SeatStatus, string> = {
    available: styles.seatAvailable,
    locked: styles.seatLocked,
    sold: styles.seatSold,
    selected: styles.seatSelected,
    disabled: styles.seatDisabled,
};

interface SeatNodeProps {
    cx: number;
    cy: number;
    r: number;
    status: SeatStatus;
    seatId: string;
    label: string;
    rowLabel: string;
    sectionName: string;
    sectionColor?: string;
    onClick: (seatId: string) => void;
    onHover: (seatId: string, x: number, y: number) => void;
    onLeave: () => void;
}

function SeatNodeInner({
    cx,
    cy,
    r,
    status,
    seatId,
    label,
    rowLabel,
    sectionName,
    sectionColor,
    onClick,
    onHover,
    onLeave,
}: SeatNodeProps) {
    const isClickable = status === 'available' || status === 'selected';
    const cursor = isClickable ? 'pointer' : status === 'disabled' || status === 'sold' || status === 'locked' ? 'not-allowed' : 'default';

    // Use section color for available seats
    const fillOverride = status === 'available' && sectionColor ? sectionColor : undefined;

    return (
        <circle
            className={`${styles.seat} ${STATUS_CLASS[status]}`}
            cx={cx}
            cy={cy}
            r={status === 'selected' ? r + 1 : r}
            style={{ cursor, ...(fillOverride ? { fill: fillOverride } : {}) }}
            // FIX m6: accessibility
            role="button"
            aria-label={`${sectionName}, Ряд ${rowLabel}, Место ${label} — ${status}`}
            tabIndex={isClickable ? 0 : -1}
            onClick={() => isClickable && onClick(seatId)}
            onKeyDown={(e) => {
                if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onClick(seatId);
                }
            }}
            // FIX m1: removed unused SVGPoint computation, just pass client coords
            onMouseEnter={(e) => onHover(seatId, e.clientX, e.clientY)}
            onMouseLeave={onLeave}
        />
    );
}

/**
 * FIX M1: Custom comparator — only re-render when position, status, or seatId change.
 * Callback refs (onClick, onHover, onLeave) are stable via useCallback in parent.
 */
const SeatNode = React.memo(SeatNodeInner, (prev, next) =>
    prev.cx === next.cx &&
    prev.cy === next.cy &&
    prev.r === next.r &&
    prev.status === next.status &&
    prev.seatId === next.seatId &&
    prev.sectionColor === next.sectionColor &&
    prev.onClick === next.onClick,
);

export default SeatNode;
