'use client';

import React from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { EventStatus } from '@/types';
import styles from './TicketTypeCard.module.css';

interface ZoneInfo {
    sectionId: string;
    rowFrom?: string;
    rowTo?: string;
    seatFrom?: number;
    seatTo?: number;
}

interface TicketTypeCardProps {
    id: string;
    eventId: string;
    name: string;
    priceSol: number;
    priceFiat?: number;
    currency?: string;
    maxSupply: number;
    mintedCount: number;
    transferable?: boolean;
    eventStatus?: EventStatus;
    zones?: ZoneInfo[];
}

function zoneLabel(z: ZoneInfo): string {
    if (z.rowFrom && z.seatFrom) {
        return `${z.sectionId} р.${z.rowFrom} м.${z.seatFrom}-${z.seatTo}`;
    }
    if (z.rowFrom) {
        return z.rowFrom === z.rowTo || !z.rowTo
            ? `${z.sectionId} р.${z.rowFrom}`
            : `${z.sectionId} р.${z.rowFrom}-${z.rowTo}`;
    }
    return z.sectionId;
}

export function TicketTypeCard({
    id,
    eventId,
    name,
    priceSol,
    priceFiat,
    currency = 'KZT',
    maxSupply,
    mintedCount,
    transferable,
    eventStatus,
    zones,
}: TicketTypeCardProps) {
    const pct = maxSupply > 0 ? (mintedCount / maxSupply) * 100 : 0;
    const isFull = mintedCount >= maxSupply;

    return (
        <Card>
            <div className={styles.card}>
                <div className={styles.header}>
                    <span className={styles.name}>🎫 {name}</span>
                </div>

                <div className={styles.price}>
                    {priceFiat != null && (
                        <span>
                            💰 <span className={styles.priceValue}>{priceFiat.toLocaleString()} {currency}</span>
                        </span>
                    )}
                    <span>
                        <span className={`${styles.priceValue} ${styles.sol}`}>{priceSol} SOL</span>
                    </span>
                </div>

                <div className={styles.progressWrapper}>
                    <div className={styles.progressBar}>
                        <div
                            className={`${styles.progressFill} ${isFull ? styles.full : ''}`}
                            style={{ width: `${Math.min(pct, 100)}%` }}
                        />
                    </div>
                    <div className={styles.progressLabel}>
                        <span>{mintedCount} / {maxSupply}</span>
                        <span>{pct.toFixed(0)}%</span>
                    </div>
                </div>

                {zones && zones.length > 0 && (
                    <div className={styles.sectionBadges}>
                        {zones.map((z, idx) => (
                            <Badge key={idx} variant="draft" dot={false}>
                                📍 {zoneLabel(z)}
                            </Badge>
                        ))}
                    </div>
                )}

                <div className={styles.footer}>
                    <div className={styles.badges}>
                        {transferable && <Badge variant="active" dot={false}>🔄 Transferable</Badge>}
                        {isFull && <Badge variant="cancelled" dot={false}>Sold Out</Badge>}
                    </div>
                    {eventStatus === 'active' && !isFull && (
                        <Link href={`/events/${eventId}/mint?typeId=${id}`}>
                            <Button variant="primary" size="sm">
                                Mint →
                            </Button>
                        </Link>
                    )}
                </div>
            </div>
        </Card>
    );
}
