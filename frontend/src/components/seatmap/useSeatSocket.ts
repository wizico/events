'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { API_URL } from '@/lib/config';
import type { SeatStatus } from '@/lib/types';

interface UseSeatSocketOptions {
    venueId: string;
    eventId: string;
    enabled?: boolean;
}

interface SeatUpdate {
    seatId: string;
    status: SeatStatus;
}

/**
 * WebSocket hook for real-time seat updates.
 * Connects to the /seats-live namespace and joins the venue:event room.
 */
export function useSeatSocket({ venueId, eventId, enabled = true }: UseSeatSocketOptions) {
    const socketRef = useRef<Socket | null>(null);
    const [updates, setUpdates] = useState<SeatUpdate[]>([]);

    const getUpdates = useCallback(() => {
        const current = [...updates];
        setUpdates([]);
        return current;
    }, [updates]);

    useEffect(() => {
        if (!enabled || !venueId || !eventId) return;

        // Construct WS URL without /api path
        const wsUrl = API_URL.replace(/\/api$/, '');
        const socket = io(`${wsUrl}/seats-live`, {
            transports: ['websocket'],
            autoConnect: true,
        });

        socketRef.current = socket;

        socket.on('connect', () => {
            socket.emit('join_room', { venueId, eventId });
        });

        socket.on('seat_locked', (data: { seatId: string }) => {
            setUpdates((prev) => [...prev, { seatId: data.seatId, status: 'locked' }]);
        });

        socket.on('seat_unlocked', (data: { seatId: string }) => {
            setUpdates((prev) => [...prev, { seatId: data.seatId, status: 'available' }]);
        });

        socket.on('batch_update', (data: { seats: Record<string, string> }) => {
            const batch = Object.entries(data.seats).map(([seatId, status]) => ({
                seatId,
                status: status as SeatStatus,
            }));
            setUpdates((prev) => [...prev, ...batch]);
        });

        socket.on('seat_sold', (data: { seatId: string }) => {
            setUpdates((prev) => [...prev, { seatId: data.seatId, status: 'sold' }]);
        });

        return () => {
            socket.emit('leave_room', { venueId, eventId });
            socket.disconnect();
            socketRef.current = null;
        };
    }, [venueId, eventId, enabled]);

    return {
        updates,
        getUpdates,
        connected: socketRef.current?.connected ?? false,
    };
}
