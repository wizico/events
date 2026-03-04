'use client';

import React from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { EventStatus } from '@/types';
import styles from './EventCard.module.css';

interface EventCardProps {
    id: string;
    title: string;
    venue: string;
    startAt: string;
    status: EventStatus;
    ticketsSold: number;
    ticketsUsed: number;
    totalTickets?: number;
}

export function EventCard({
    id,
    title,
    venue,
    startAt,
    status,
    ticketsSold,
    ticketsUsed,
    totalTickets,
}: EventCardProps) {
    const date = new Date(startAt).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    const remaining = totalTickets ? totalTickets - ticketsSold : 0;

    return (
        <Link href={`/events/${id}`} className={styles.cardLink}>
            <Card glow clickable>
                <div className={styles.card}>
                    <div className={styles.header}>
                        <h3 className={styles.title}>{title}</h3>
                        <Badge variant={status} />
                    </div>

                    <div className={styles.meta}>
                        <span className={styles.metaItem}>📅 {date}</span>
                        <span className={styles.metaItem}>📍 {venue}</span>
                    </div>

                    <div className={styles.stats}>
                        <div className={styles.stat}>
                            <span className={styles.statValue}>{ticketsSold}</span>
                            <span className={styles.statLabel}>Продано</span>
                        </div>
                        <div className={styles.stat}>
                            <span className={styles.statValue}>{remaining}</span>
                            <span className={styles.statLabel}>Осталось</span>
                        </div>
                        <div className={styles.stat}>
                            <span className={styles.statValue}>{ticketsUsed}</span>
                            <span className={styles.statLabel}>Прошли</span>
                        </div>
                    </div>

                    <div className={styles.footer}>
                        <Badge variant={status}>{status}</Badge>
                        <Button variant="ghost" size="sm">
                            Управление →
                        </Button>
                    </div>
                </div>
            </Card>
        </Link>
    );
}
