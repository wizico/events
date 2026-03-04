import { useState, useEffect, useCallback } from 'react';
import { tokenLogin, setAccessToken, getStoredToken, clearToken } from '../api/client';
import type { TicketData } from '../types';

// ───── Mock data for offline/demo mode ─────────────────────────
const MOCK_TICKET: TicketData = {
    id: 'mock-ticket-001',
    eventId: 'mock-event-001',
    mintAddress: '9WzDXtg3mPxNS2DKq1rSJnBtAWWM',
    ownerWallet: 'BvZpFq7cJ0kTfXhWuP8dMn2xLR',
    txSignature: 'tx-mock-123',
    status: 'active',
    entryCount: 0,
    createdAt: new Date().toISOString(),
    event: {
        id: 'mock-event-001',
        title: 'DevConf Almaty 2026',
        venue: 'Almaty Arena',
        startAt: '2026-06-15T09:00:00Z',
        endAt: '2026-06-15T18:00:00Z',
        status: 'active',
        imageUrl: null,
    },
    ticketType: {
        id: 'mock-type-001',
        name: 'Standard',
        description: 'Standard entry ticket',
        maxEntries: 1,
        transferable: true,
        priceSol: '0.5',
        priceFiat: '5000',
        currency: 'KZT',
    },
};

interface AuthState {
    isAuthenticated: boolean;
    isLoading: boolean;
    error: string | null;
    ticket: TicketData | null;
    isMock: boolean;
}

export function useAuth() {
    const [state, setState] = useState<AuthState>({
        isAuthenticated: false,
        isLoading: true,
        error: null,
        ticket: null,
        isMock: false,
    });

    const authenticate = useCallback(async (token: string) => {
        setState(s => ({ ...s, isLoading: true, error: null }));

        try {
            const response = await tokenLogin(token);
            setAccessToken(response.accessToken);
            setState({
                isAuthenticated: true,
                isLoading: false,
                error: null,
                ticket: null,
                isMock: false,
            });
        } catch (err) {
            // Show the real error — don't silently fall back to mock
            const message = err instanceof Error ? err.message : 'Не удалось войти';
            setState({
                isAuthenticated: false,
                isLoading: false,
                error: `Ошибка авторизации: ${message}`,
                ticket: null,
                isMock: false,
            });
        }
    }, []);

    useEffect(() => {
        // Check for existing session
        const existingToken = getStoredToken();
        if (existingToken) {
            setState(s => ({
                ...s,
                isAuthenticated: true,
                isLoading: false,
            }));
            return;
        }

        // Extract auth_token from URL (/t/:token)
        const path = window.location.pathname;
        const match = path.match(/^\/t\/(.+)$/);
        if (match) {
            const urlToken = match[1];
            authenticate(urlToken);
            return;
        }

        // No token found → use mock mode for demo
        setState({
            isAuthenticated: true,
            isLoading: false,
            error: null,
            ticket: MOCK_TICKET,
            isMock: true,
        });
    }, [authenticate]);

    const logout = useCallback(() => {
        clearToken();
        setState({
            isAuthenticated: false,
            isLoading: false,
            error: null,
            ticket: null,
            isMock: false,
        });
    }, []);

    return { ...state, authenticate, logout };
}
