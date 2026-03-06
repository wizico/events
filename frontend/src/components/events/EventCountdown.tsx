'use client';

import { useState, useEffect } from 'react';
import styles from './EventCountdown.module.css';

interface EventCountdownProps {
    targetDate: string;
}

interface TimeLeft {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
}

function calcTimeLeft(target: Date): TimeLeft | null {
    const diff = target.getTime() - Date.now();
    if (diff <= 0) return null;

    return {
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / (1000 * 60)) % 60),
        seconds: Math.floor((diff / 1000) % 60),
    };
}

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

export function EventCountdown({ targetDate }: EventCountdownProps) {
    // C1: Initialize as null to avoid SSR/CSR hydration mismatch
    const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null);

    useEffect(() => {
        // C2: Create target inside useEffect to avoid stale closure
        const target = new Date(targetDate);

        // Set initial value on mount
        setTimeLeft(calcTimeLeft(target));

        const timer = setInterval(() => {
            const tl = calcTimeLeft(target);
            setTimeLeft(tl);
            if (!tl) clearInterval(timer);
        }, 1000);

        return () => clearInterval(timer);
    }, [targetDate]);

    if (!timeLeft) return null;

    return (
        // m4: Add aria-live for screen readers
        <div className={styles.wrapper} aria-live="polite" aria-label="Обратный отсчёт до начала">
            <span className={styles.label}>Начало через</span>
            <div className={styles.grid} id="event-countdown">
                <div className={styles.unit}>
                    <span className={styles.value}>{timeLeft.days}</span>
                    <span className={styles.unitLabel}>дн</span>
                </div>
                <span className={styles.separator}>:</span>
                <div className={styles.unit}>
                    <span className={styles.value}>{pad(timeLeft.hours)}</span>
                    <span className={styles.unitLabel}>ч</span>
                </div>
                <span className={styles.separator}>:</span>
                <div className={styles.unit}>
                    <span className={styles.value}>
                        {pad(timeLeft.minutes)}
                    </span>
                    <span className={styles.unitLabel}>мин</span>
                </div>
                <span className={styles.separator}>:</span>
                <div className={styles.unit}>
                    <span className={styles.value}>
                        {pad(timeLeft.seconds)}
                    </span>
                    <span className={styles.unitLabel}>сек</span>
                </div>
            </div>
        </div>
    );
}
