'use client';

import { clusterApiUrl } from '@solana/web3.js';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import { SOLANA_NETWORK, SOLANA_RPC_URL } from './constants';

export const endpoint = SOLANA_RPC_URL || clusterApiUrl(SOLANA_NETWORK);

/** Factory — create new adapters per provider mount to avoid SSR/HMR issues */
export function getWallets() {
    const wallets = [
        new PhantomWalletAdapter(),
        new SolflareWalletAdapter(),
    ];
    // Deduplicate by name — some adapters register twice (e.g. MetaMask)
    const seen = new Set<string>();
    return wallets.filter((w) => {
        if (seen.has(w.name)) return false;
        seen.add(w.name);
        return true;
    });
}
