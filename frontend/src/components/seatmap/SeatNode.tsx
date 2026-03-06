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
    onClick,
    onHover,
    onLeave,
}: SeatNodeProps) {
    const isClickable = status === 'available' || status === 'selected';

    return (
        <circle
            className={`${styles.seat} ${STATUS_CLASS[status]}`}
            cx={cx}
            cy={cy}
            r={status === 'selected' ? r + 1 : r}
            onClick={() => isClickable && onClick(seatId)}
            onMouseEnter={(e) => {
                const svg = (e.target as SVGElement).ownerSVGElement;
                if (!svg) return;
                const pt = svg.createSVGPoint();
                pt.x = e.clientX;
                pt.y = e.clientY;
                const ctm = svg.getScreenCTM()?.inverse();
                if (!ctm) return;
                onHover(seatId, e.clientX, e.clientY);
            }}
            onMouseLeave={onLeave}
        />
    );
}

const SeatNode = React.memo(SeatNodeInner);
export default SeatNode;
