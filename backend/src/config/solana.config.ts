export const SOLANA_CONFIG = {
    devnet: {
        rpcUrl: 'https://api.devnet.solana.com',
        network: 'devnet' as const,
        explorerUrl: 'https://explorer.solana.com/?cluster=devnet',
        airdropAvailable: true,
        confirmationTimeout: 30_000,
    },
    'mainnet-beta': {
        rpcUrl: process.env.SOLANA_RPC_URL!,
        network: 'mainnet-beta' as const,
        explorerUrl: 'https://explorer.solana.com',
        airdropAvailable: false,
        confirmationTimeout: 60_000,
    },
};

export type SolanaNetwork = keyof typeof SOLANA_CONFIG;
