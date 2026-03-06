'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import styles from './CountdownTimer.module.css';

interface CountdownTimerProps {
    expiresAt: string;
    onExpired?: () => void;
}

export function CountdownTimer({ expiresAt, onExpired }: CountdownTimerProps) {
    const calcRemaining = useCallback(() => {
        const diff = new Date(expiresAt).getTime() - Date.now();
        return Math.max(0, Math.floor(diff / 1000));
    }, [expiresAt]);

    const [remaining, setRemaining] = useState(calcRemaining);

    // FIX M1: Store onExpired in a ref to avoid re-render loop from unstable callbacks
    const onExpiredRef = useRef(onExpired);
    onExpiredRef.current = onExpired;

    useEffect(() => {
        const interval = setInterval(() => {
            const r = calcRemaining();
            setRemaining(r);
            if (r <= 0) {
                clearInterval(interval);
                onExpiredRef.current?.();
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [calcRemaining]); // onExpired removed from deps — accessed via ref

    if (remaining <= 0) {
        return <span className={styles.expired}>Истекло</span>;
    }

    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;

    return (
        <span className={`${styles.timer} ${remaining <= 60 ? styles.urgent : ''}`}>
            {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
        </span>
    );
}
