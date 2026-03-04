import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Connection } from '@solana/web3.js';
import { Inject } from '@nestjs/common';

interface RpcEndpoint {
    url: string;
    weight: number;
    maxRetries: number;
    timeoutMs: number;
}

@Injectable()
export class SolanaConnectionService {
    private readonly logger = new Logger(SolanaConnectionService.name);
    private readonly endpoints: RpcEndpoint[];
    private readonly connections = new Map<string, Connection>();

    constructor(
        @Inject(ConfigService) private readonly configService: ConfigService,
    ) {
        this.endpoints = [
            {
                url: this.configService.get<string>(
                    'SOLANA_RPC_URL',
                    'https://api.devnet.solana.com',
                ),
                weight: 10,
                maxRetries: this.configService.get<number>('SOLANA_MAX_RETRIES', 3),
                timeoutMs: this.configService.get<number>(
                    'SOLANA_TX_TIMEOUT_MS',
                    30_000,
                ),
            },
            {
                url: this.configService.get<string>('SOLANA_RPC_FALLBACK_URL', ''),
                weight: 5,
                maxRetries: 2,
                timeoutMs: 30_000,
            },
            {
                url: 'https://api.mainnet-beta.solana.com',
                weight: 1,
                maxRetries: 1,
                timeoutMs: 60_000,
            },
        ].filter((e) => e.url); // remove unconfigured

        const commitment = this.configService.get<string>(
            'SOLANA_COMMITMENT',
            'confirmed',
        ) as 'processed' | 'confirmed' | 'finalized';

        for (const ep of this.endpoints) {
            this.connections.set(
                ep.url,
                new Connection(ep.url, {
                    commitment,
                    confirmTransactionInitialTimeout: ep.timeoutMs,
                }),
            );
        }

        this.logger.log(
            `Initialized with ${this.endpoints.length} RPC endpoint(s). ` +
            `Primary: ${this.endpoints[0]?.url}`,
        );
    }

    /**
     * Execute an RPC call with automatic failover.
     * Tries endpoints in weight order, falls back on error.
     */
    async execute<T>(
        fn: (connection: Connection) => Promise<T>,
        operation = 'rpc-call',
    ): Promise<T> {
        const sorted = [...this.endpoints].sort((a, b) => b.weight - a.weight);
        let lastError: Error | null = null;

        for (const endpoint of sorted) {
            const connection = this.connections.get(endpoint.url)!;

            for (let attempt = 1; attempt <= endpoint.maxRetries; attempt++) {
                try {
                    return await fn(connection);
                } catch (error) {
                    lastError = error as Error;

                    // Rate limit → immediately switch to next provider
                    if (this.isRateLimitError(error)) {
                        this.logger.warn(
                            `RPC rate limit on ${endpoint.url}, switching to next provider`,
                        );
                        break;
                    }

                    // Network error → retry with exponential backoff
                    if (attempt < endpoint.maxRetries) {
                        const delay = Math.min(1000 * Math.pow(2, attempt), 10_000);
                        this.logger.warn(
                            `RPC ${operation} failed (attempt ${attempt}/${endpoint.maxRetries}), ` +
                            `retrying in ${delay}ms: ${(error as Error).message}`,
                        );
                        await this.sleep(delay);
                    }
                }
            }
        }

        throw new Error(
            `All RPC endpoints exhausted for ${operation}: ${lastError?.message}`,
        );
    }

    /** Get primary connection for direct use */
    getConnection(): Connection {
        return this.connections.get(this.endpoints[0].url)!;
    }

    /** Health check — compare local slot with public reference */
    async checkHealth(): Promise<{ healthy: boolean; slotLag: number }> {
        try {
            const localSlot = await this.getConnection().getSlot();
            const referenceConnection = new Connection(
                'https://api.mainnet-beta.solana.com',
            );
            const referenceSlot = await referenceConnection.getSlot();

            const slotLag = referenceSlot - localSlot;
            const healthy = slotLag < 150;

            return { healthy, slotLag };
        } catch {
            return { healthy: false, slotLag: -1 };
        }
    }

    private isRateLimitError(error: unknown): boolean {
        const msg = (error as Error).message?.toLowerCase() ?? '';
        return (
            msg.includes('429') ||
            msg.includes('rate limit') ||
            msg.includes('too many')
        );
    }

    private sleep(ms: number): Promise<void> {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
