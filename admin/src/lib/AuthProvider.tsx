'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { api } from './api';
import { API_BASE_URL } from './constants';

import bs58 from 'bs58';

interface AuthState {
    isAuthenticated: boolean;
    isLoading: boolean;
    organizerId: string | null;
    wallet: string | null;
    error: string | null;
    logout: () => void;
}

const AuthContext = createContext<AuthState>({
    isAuthenticated: false,
    isLoading: false,
    organizerId: null,
    wallet: null,
    error: null,
    logout: () => { },
});

export function useAuth() {
    return useContext(AuthContext);
}

/**
 * AuthProvider bridges Solana wallet adapter → Backend JWT auth.
 *
 * Flow:
 * 1. User clicks "Connect Wallet" (WalletMultiButton)
 * 2. Wallet adapter connects → publicKey becomes available
 * 3. AuthProvider intercepts → requests nonce from backend
 * 4. Signs nonce message with wallet → sends to POST /auth/login
 * 5. Backend verifies Ed25519 signature → returns JWT
 * 6. JWT stored in localStorage via api.setToken()
 *
 * On disconnect → JWT cleared, user logged out.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
    const { publicKey, signMessage, connected, disconnect } = useWallet();
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [organizerId, setOrganizerId] = useState<string | null>(null);
    const [wallet, setWallet] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const loginAttemptedRef = useRef<string | null>(null);

    // Check for existing token on mount
    useEffect(() => {
        const token = api.getToken();
        if (token) {
            try {
                // Decode JWT payload to get organizerId (not verifying signature client-side)
                const payload = JSON.parse(atob(token.split('.')[1]));
                if (payload.exp && payload.exp * 1000 > Date.now()) {
                    setIsAuthenticated(true);
                    setOrganizerId(payload.organizerId);
                    setWallet(payload.wallet);
                } else {
                    api.setToken(null);
                }
            } catch {
                api.setToken(null);
            }
        }
    }, []);

    // Trigger auth flow when wallet connects
    useEffect(() => {
        if (!connected || !publicKey || !signMessage) {
            return;
        }

        const walletAddress = publicKey.toBase58();

        // Already authenticated with this wallet
        if (isAuthenticated && wallet === walletAddress) return;

        // Don't retry for the same wallet if we already attempted
        if (loginAttemptedRef.current === walletAddress) return;

        loginAttemptedRef.current = walletAddress;
        performLogin(walletAddress);
    }, [connected, publicKey, signMessage, isAuthenticated, wallet]);

    // Clear auth on disconnect
    useEffect(() => {
        if (!connected && isAuthenticated) {
            handleLogout();
        }
    }, [connected]);

    const performLogin = async (walletAddress: string) => {
        if (!signMessage) return;

        setIsLoading(true);
        setError(null);

        try {
            // 1. Get nonce from backend
            const nonceRes = await fetch(
                `${API_BASE_URL}/auth/nonce?wallet=${walletAddress}`,
            );
            if (!nonceRes.ok) throw new Error('Failed to get nonce');
            const nonceJson = await nonceRes.json();
            const nonce = nonceJson.data?.nonce ?? nonceJson.nonce;

            // 2. Sign the nonce message with wallet
            const messageBytes = new TextEncoder().encode(nonce);
            const signature = await signMessage(messageBytes);

            // 3. Convert signature to base58
            const signatureBase58 = bs58.encode(signature);

            // 4. Send to backend for verification
            const loginRes = await fetch(`${API_BASE_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    wallet: walletAddress,
                    signature: signatureBase58,
                    nonce: nonce.replace('Sign this message to authenticate: ', ''),
                }),
            });

            if (!loginRes.ok) {
                const err = await loginRes.json().catch(() => ({}));
                throw new Error(err.message || 'Login failed');
            }

            const loginJson = await loginRes.json();
            const accessToken = loginJson.data?.accessToken ?? loginJson.accessToken;
            const orgId = loginJson.data?.organizerId ?? loginJson.organizerId;

            // 5. Store JWT
            api.setToken(accessToken);
            setIsAuthenticated(true);
            setOrganizerId(orgId);
            setWallet(walletAddress);
        } catch (err) {
            console.error('[Auth] Login failed:', err);
            setError(err instanceof Error ? err.message : 'Authentication failed');
            loginAttemptedRef.current = null; // Allow retry
        } finally {
            setIsLoading(false);
        }
    };

    const handleLogout = useCallback(() => {
        api.setToken(null);
        setIsAuthenticated(false);
        setOrganizerId(null);
        setWallet(null);
        setError(null);
        loginAttemptedRef.current = null;
        if (connected) {
            disconnect().catch(() => { });
        }
    }, [connected, disconnect]);

    return (
        <AuthContext.Provider
            value={{
                isAuthenticated,
                isLoading,
                organizerId,
                wallet,
                error,
                logout: handleLogout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}
