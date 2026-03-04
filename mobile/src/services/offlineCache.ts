import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Offline ticket record for local verification
 */
export interface OfflineTicket {
    ticketId: string;
    mintAddress: string;
    ownerWallet: string;
    ticketType: string;
    maxEntries: number;
    entryCount: number;
    localEntryCount: number;
    status: 'active' | 'used' | 'revoked' | 'expired';
}

/**
 * Offline scan log entry — queued for sync when back online
 */
export interface OfflineScanLog {
    ticketId: string;
    gateId: string;
    result: 'offline_valid' | 'used' | 'invalid';
    scannedAt: string;   // ISO string
    syncedAt: string | null;
}

export type OfflinePolicy = 'pessimistic' | 'optimistic' | 'block';

const CACHE_KEY_PREFIX = 'offline_cache_';
const SCAN_LOG_KEY = 'offline_scan_logs';

/**
 * Save a batch of tickets to local cache for an event
 */
export async function cacheTickets(
    eventId: string,
    tickets: OfflineTicket[],
): Promise<void> {
    const key = `${CACHE_KEY_PREFIX}${eventId}`;
    await AsyncStorage.setItem(key, JSON.stringify(tickets));
}

/**
 * Get cached tickets for an event
 */
export async function getCachedTickets(
    eventId: string,
): Promise<OfflineTicket[]> {
    const key = `${CACHE_KEY_PREFIX}${eventId}`;
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
}

/**
 * Verify a ticket offline using local cache
 */
export function verifyOffline(
    ticket: OfflineTicket,
    policy: OfflinePolicy,
): { result: 'offline_valid' | 'used' | 'invalid' | 'blocked'; reason?: string } {
    if (ticket.status !== 'active') {
        return { result: 'invalid', reason: `Ticket status: ${ticket.status}` };
    }

    const totalEntries = ticket.entryCount + ticket.localEntryCount;
    if (ticket.maxEntries > 0 && totalEntries >= ticket.maxEntries) {
        return { result: 'used', reason: 'Max entries reached (local count)' };
    }

    switch (policy) {
        case 'block':
            return { result: 'blocked', reason: 'Offline entry not allowed for this event' };

        case 'pessimistic':
            if (ticket.maxEntries === 1) {
                return { result: 'blocked', reason: 'Single-entry tickets blocked in offline mode' };
            }
            ticket.localEntryCount++;
            return { result: 'offline_valid' };

        case 'optimistic':
            ticket.localEntryCount++;
            return { result: 'offline_valid' };
    }
}

/**
 * Queue a scan log for later sync
 */
export async function queueScanLog(log: OfflineScanLog): Promise<void> {
    const raw = await AsyncStorage.getItem(SCAN_LOG_KEY);
    const logs: OfflineScanLog[] = raw ? JSON.parse(raw) : [];
    logs.push(log);
    await AsyncStorage.setItem(SCAN_LOG_KEY, JSON.stringify(logs));
}

/**
 * Get pending scan logs
 */
export async function getPendingScanLogs(): Promise<OfflineScanLog[]> {
    const raw = await AsyncStorage.getItem(SCAN_LOG_KEY);
    return raw ? JSON.parse(raw) : [];
}

/**
 * Clear synced scan logs
 */
export async function clearSyncedLogs(): Promise<void> {
    await AsyncStorage.removeItem(SCAN_LOG_KEY);
}
