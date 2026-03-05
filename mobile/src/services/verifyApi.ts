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

// ─── Offline Sync Types ───────────────────────────────────────

export interface OfflineTicketDto {
    ticketId: string;
    mintAddress: string;
    ownerWallet: string;
    ticketType: string;
    maxEntries: number;
    entryCount: number;
    status: string;
}

export interface TicketsCacheResponse {
    eventId: string;
    gatePubkey: string | null;
    offlinePolicy: string;
    syncVersion: number;
    validUntil: string;
    tickets: OfflineTicketDto[];
}

interface TicketsDeltaResponse {
    syncVersion: number;
    tickets: OfflineTicketDto[];
}

interface FlushResponse {
    synced: number;
    conflicts: Array<{ ticketId: string; reason: string }>;
}

// ─── Offline Sync API ─────────────────────────────────────────

/**
 * GET /verify/tickets-cache/:eventId — full ticket dump for initial sync
 */
export async function fetchTicketsCache(
    eventId: string,
): Promise<TicketsCacheResponse> {
    return apiFetch<TicketsCacheResponse>(`/verify/tickets-cache/${eventId}`);
}

/**
 * GET /verify/tickets-delta/:eventId?since=<version> — incremental updates
 */
export async function fetchTicketsDelta(
    eventId: string,
    since: number,
): Promise<TicketsDeltaResponse> {
    return apiFetch<TicketsDeltaResponse>(
        `/verify/tickets-delta/${eventId}?since=${since}`,
    );
}

/**
 * POST /verify/offline-scans — bulk flush offline scan logs
 */
export async function flushOfflineScans(
    eventId: string,
    logs: Array<{ ticketId: string; gateId: string; result: string; scannedAt: string }>,
): Promise<FlushResponse> {
    return apiFetch<FlushResponse>('/verify/offline-scans', {
        method: 'POST',
        body: JSON.stringify({ eventId, logs }),
    });
}

