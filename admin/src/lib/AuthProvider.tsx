'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from './api';
import { API_BASE_URL } from './constants';

interface AuthUser {
    id: string;
    email: string;
    displayName: string | null;
    role: string;
    organizerId: string | null;
    emailVerified: boolean;
}

interface AuthState {
    isAuthenticated: boolean;
    isLoading: boolean;
    user: AuthUser | null;
    error: string | null;
    login: (email: string, password: string) => Promise<void>;
    logout: () => void;
}

const AuthContext = createContext<AuthState>({
    isAuthenticated: false,
    isLoading: false,
    user: null,
    error: null,
    login: async () => { },
    logout: () => { },
});

export function useAuth() {
    return useContext(AuthContext);
}

/**
 * AuthProvider — Email/Password authentication.
 *
 * Flow:
 * 1. On mount: check JWT in localStorage, decode, verify exp
 * 2. Login: POST /auth/email-login → store JWT → setState
 * 3. Logout: clear JWT → setState
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [user, setUser] = useState<AuthUser | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Check for existing token on mount
    useEffect(() => {
        const token = api.getToken();
        if (token) {
            try {
                const payload = JSON.parse(atob(token.split('.')[1]));
                if (payload.exp && payload.exp * 1000 > Date.now()) {
                    setIsAuthenticated(true);
                    setUser({
                        id: payload.userId || '',
                        email: payload.email || '',
                        displayName: payload.displayName || '',
                        role: payload.role || 'organizer',
                        organizerId: payload.organizerId || null,
                        emailVerified: payload.emailVerified ?? true,
                    });
                } else {
                    api.setToken(null);
                }
            } catch {
                api.setToken(null);
            }
        }
    }, []);

    const login = useCallback(async (email: string, password: string) => {
        setIsLoading(true);
        setError(null);

        try {
            const res = await fetch(`${API_BASE_URL}/auth/email-login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.message || 'Login failed');
            }

            const json = await res.json();
            const data = json.data !== undefined ? json.data : json;

            api.setToken(data.accessToken);
            setIsAuthenticated(true);
            setUser(data.user);
        } catch (err) {
            console.error('[Auth] Login failed:', err);
            setError(err instanceof Error ? err.message : 'Authentication failed');
        } finally {
            setIsLoading(false);
        }
    }, []);

    const logout = useCallback(() => {
        api.setToken(null);
        setIsAuthenticated(false);
        setUser(null);
        setError(null);
    }, []);

    return (
        <AuthContext.Provider
            value={{
                isAuthenticated,
                isLoading,
                user,
                error,
                login,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}
