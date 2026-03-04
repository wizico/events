'use client';

import { clusterApiUrl } from '@solana/web3.js';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import { SOLANA_NETWORK, SOLANA_RPC_URL } from './constants';

export const endpoint = SOLANA_RPC_URL || clusterApiUrl(SOLANA_NETWORK);

/** Factory — create new adapters per provider mount to avoid SSR/HMR issues */
export function getWallets() {
    return [
        new PhantomWalletAdapter(),
        new SolflareWalletAdapter(),
    ];
}
