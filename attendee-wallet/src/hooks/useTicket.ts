import { useState, useEffect, useCallback } from 'react';
import { getTicket } from '../api/client';
import type { TicketData } from '../types';

export function useTicket(mockTicket: TicketData | null, isMock: boolean, isAuthenticated: boolean) {
    const [ticket, setTicket] = useState<TicketData | null>(mockTicket);
    const [loading, setLoading] = useState(!isMock);
    const [error, setError] = useState<string | null>(null);

    const fetchTicket = useCallback(async () => {
        if (isMock && mockTicket) {
            setTicket(mockTicket);
            setLoading(false);
            return;
        }

        if (!isAuthenticated) return;

        try {
            setLoading(true);
            const data = await getTicket();
            setTicket(data);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load ticket');
        } finally {
            setLoading(false);
        }
    }, [isMock, mockTicket, isAuthenticated]);

    useEffect(() => {
        fetchTicket();
    }, [fetchTicket]);

    return { ticket, loading, error, refetch: fetchTicket };
}
