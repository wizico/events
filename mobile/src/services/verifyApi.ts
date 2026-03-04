import { apiFetch } from './api';

export interface VerifyResult {
    result: 'valid' | 'used' | 'invalid';
    reason?: string;
    ticketType?: string;
    seat?: string;
    entryNumber?: number;
    maxEntries?: number;
    usedAt?: string;
    usedGate?: string;
}

/**
 * POST /verify — atomic verify + mark-used
 */
export async function verifyTicket(
    payload: string,
    gateId: string,
): Promise<VerifyResult> {
    return apiFetch<VerifyResult>('/verify', {
        method: 'POST',
        body: JSON.stringify({ payload, gateId }),
    });
}

/**
 * POST /verify/dry-run — verify without state change
 */
export async function dryRunVerify(
    payload: string,
    gateId: string,
): Promise<VerifyResult> {
    return apiFetch<VerifyResult>('/verify/dry-run', {
        method: 'POST',
        body: JSON.stringify({ payload, gateId }),
    });
}
