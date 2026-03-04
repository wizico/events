'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { WS_URL } from './constants';
import { api } from './api';
import type { LiveStats, ScanEvent } from '@/types';

const MAX_FEED_ITEMS = 50;

interface UseSocketReturn {
    stats: LiveStats;
    feed: ScanEvent[];
    connected: boolean;
    reconnecting: boolean;
}

const INITIAL_STATS: LiveStats = {
    totalEntered: 0,
    totalTickets: 0,
    flowPerMinute: 0,
    rejected: 0,
    byGate: {},
};

/**
 * Custom hook for WebSocket connection to the /live namespace.
 * Handles JWT authentication, room join/leave, and live data streaming.
 *
 * @param eventId - The event to subscribe to
 * @param soundEnabled - Whether to play sound on invalid scans
 */
export function useSocket(eventId: string, soundEnabled = true): UseSocketReturn {
    const [stats, setStats] = useState<LiveStats>(INITIAL_STATS);
    const [feed, setFeed] = useState<ScanEvent[]>([]);
    const [connected, setConnected] = useState(false);
    const [reconnecting, setReconnecting] = useState(false);
    const socketRef = useRef<Socket | null>(null);
    const invalidSoundRef = useRef<HTMLAudioElement | null>(null);

    // Preload invalid scan sound
    useEffect(() => {
        if (typeof window !== 'undefined') {
            invalidSoundRef.current = new Audio('/sounds/invalid.mp3');
            invalidSoundRef.current.volume = 0.5;
        }
    }, []);

    const playInvalidSound = useCallback(() => {
        if (soundEnabled && invalidSoundRef.current) {
            invalidSoundRef.current.currentTime = 0;
            invalidSoundRef.current.play().catch(() => {
                // Autoplay blocked — ignore
            });
        }
    }, [soundEnabled]);

    useEffect(() => {
        const token = api.getToken();
        if (!token) return;

        const socket = io(`${WS_URL}/live`, {
            auth: { token },
            query: { token },
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionAttempts: Infinity,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000,
        });

        socketRef.current = socket;

        // ─── Connection Lifecycle ────────────────────────────
        socket.on('connect', () => {
            setConnected(true);
            setReconnecting(false);
            socket.emit('join', { eventId });
        });

        socket.on('disconnect', () => {
            setConnected(false);
        });

        socket.io.on('reconnect_attempt', () => {
            setReconnecting(true);
        });

        socket.on('joined', () => {
            // Room joined successfully
        });

        socket.on('error', (err: { message: string }) => {
            console.error('[LiveDashboard WS] Error:', err.message);
        });

        // ─── Data Events ─────────────────────────────────────
        socket.on('stats', (payload: { type: string; data: LiveStats }) => {
            setStats(payload.data);
        });

        socket.on('scan', (payload: { type: string; data: ScanEvent }) => {
            const scan = payload.data;

            setFeed((prev) => {
                const newFeed = [
                    { ...scan, id: scan.id || `${Date.now()}-${Math.random()}` },
                    ...prev,
                ].slice(0, MAX_FEED_ITEMS);
                return newFeed;
            });

            // Play sound on invalid scan
            if (scan.result !== 'valid') {
                playInvalidSound();
            }
        });

        // ─── Cleanup ─────────────────────────────────────────
        return () => {
            socket.emit('leave', { eventId });
            socket.disconnect();
            socketRef.current = null;
        };
    }, [eventId, playInvalidSound]);

    return { stats, feed, connected, reconnecting };
}
