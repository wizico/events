'use client';

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { API_URL } from '@/lib/config';
import type { SeatStatus } from '@/lib/types';

interface UseSeatSocketOptions {
    venueId: string;
    eventId: string;
    enabled?: boolean;
    /** Callback fired when updates arrive — replaces the old state-based approach (FIX M2) */
    onUpdates?: (updates: SeatUpdate[]) => void;
}

interface SeatUpdate {
    seatId: string;
    status: SeatStatus;
}

/**
 * WebSocket hook for real-time seat updates.
 * FIX M2: Uses ref-based buffer + callback instead of state to avoid infinite loops.
 * FIX m2: Strips /api/v1 (or /api) from API_URL for WS connection.
 */
export function useSeatSocket({ venueId, eventId, enabled = true, onUpdates }: UseSeatSocketOptions) {
    const socketRef = useRef<Socket | null>(null);
    const bufferRef = useRef<SeatUpdate[]>([]);
    const onUpdatesRef = useRef(onUpdates);
    onUpdatesRef.current = onUpdates;

    const consumeUpdates = useCallback(() => {
        const batch = bufferRef.current;
        bufferRef.current = [];
        return batch;
    }, []);

    useEffect(() => {
        if (!enabled || !venueId || !eventId) return;

        // FIX m2: strip /api or /api/v1 from the end of the URL
        const wsUrl = API_URL.replace(/\/api(\/v\d+)?$/, '');
        const socket = io(`${wsUrl}/seats-live`, {
            transports: ['websocket'],
            autoConnect: true,
        });

        socketRef.current = socket;

        const pushUpdate = (update: SeatUpdate) => {
            bufferRef.current.push(update);
            onUpdatesRef.current?.([update]);
        };

        const pushBatch = (updates: SeatUpdate[]) => {
            bufferRef.current.push(...updates);
            onUpdatesRef.current?.(updates);
        };

        socket.on('connect', () => {
            socket.emit('join_room', { venueId, eventId });
        });

        socket.on('seat_locked', (data: { seatId: string }) => {
            pushUpdate({ seatId: data.seatId, status: 'locked' });
        });

        socket.on('seat_unlocked', (data: { seatId: string }) => {
            pushUpdate({ seatId: data.seatId, status: 'available' });
        });

        socket.on('batch_update', (data: { seats: Record<string, string> }) => {
            const batch = Object.entries(data.seats).map(([seatId, status]) => ({
                seatId,
                status: status as SeatStatus,
            }));
            pushBatch(batch);
        });

        socket.on('seat_sold', (data: { seatId: string }) => {
            pushUpdate({ seatId: data.seatId, status: 'sold' });
        });

        return () => {
            socket.emit('leave_room', { venueId, eventId });
            socket.disconnect();
            socketRef.current = null;
        };
    }, [venueId, eventId, enabled]);

    return {
        consumeUpdates,
        connected: socketRef.current?.connected ?? false,
    };
}
