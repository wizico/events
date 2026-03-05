import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { decodeQR, verifySignature, isExpired, TicketQRPayload } from './qrDecoder';
import {
    fetchTicketsCache,
    fetchTicketsDelta,
    flushOfflineScans,
    TicketsCacheResponse,
    OfflineTicketDto,
} from './verifyApi';

// ─── Types ────────────────────────────────────────────────────

export type OfflinePolicy = 'pessimistic' | 'optimistic' | 'block';

export interface OfflineScanLog {
    ticketId: string;
    gateId: string;
    result: 'offline_valid' | 'used' | 'invalid';
    scannedAt: string; // ISO
}

export interface OfflineVerifyResult {
    result: 'offline_valid' | 'used' | 'invalid' | 'blocked' | 'expired' | 'not_found' | 'bad_signature';
    reason?: string;
    ticketType?: string;
    maxEntries?: number;
    entryNumber?: number;
}

export interface SyncStatus {
    ticketCount: number;
    pendingLogs: number;
    lastSyncAt: string | null;    // ISO
    validUntil: string | null;    // ISO
    isStale: boolean;
}

// ─── Storage Keys ─────────────────────────────────────────────

const KEY_TICKETS = 'offline_tickets_';
const KEY_SCAN_LOGS = 'offline_scan_logs';
const KEY_NONCES = 'offline_nonces_';
const KEY_META = 'offline_meta_';

interface CacheMeta {
    eventId: string;
    gatePubkey: string | null;
    offlinePolicy: OfflinePolicy;
    syncVersion: number;
    lastSyncAt: string;
    validUntil: string;
}

// ─── Initial Sync ─────────────────────────────────────────────

/**
 * Download all tickets for an event from the backend.
 * Called once when scanner starts.
 */
export async function initialSync(eventId: string): Promise<SyncStatus> {
    try {
        const data: TicketsCacheResponse = await fetchTicketsCache(eventId);

        // Store tickets as a map keyed by ticketId
        const ticketsMap: Record<string, OfflineTicketDto & { localEntryCount: number }> = {};
        for (const t of data.tickets) {
            ticketsMap[t.ticketId] = { ...t, localEntryCount: 0 };
        }

        await AsyncStorage.setItem(
            KEY_TICKETS + eventId,
            JSON.stringify(ticketsMap),
        );

        const meta: CacheMeta = {
            eventId,
            gatePubkey: data.gatePubkey,
            offlinePolicy: data.offlinePolicy as OfflinePolicy,
            syncVersion: data.syncVersion,
            lastSyncAt: new Date().toISOString(),
            validUntil: data.validUntil,
        };

        await AsyncStorage.setItem(KEY_META + eventId, JSON.stringify(meta));
        await AsyncStorage.setItem(KEY_NONCES + eventId, JSON.stringify([]));

        return {
            ticketCount: data.tickets.length,
            pendingLogs: await getPendingLogCount(),
            lastSyncAt: meta.lastSyncAt,
            validUntil: meta.validUntil,
            isStale: false,
        };
    } catch (err) {
        console.warn('[OfflineService] Initial sync failed:', err);
        // Return cached status if available
        return getSyncStatus(eventId);
    }
}

// ─── Offline Verify ───────────────────────────────────────────

/**
 * Verify a ticket QR code using local cache.
 * Follows docs/05-qr-and-anti-fraud.md verification flowchart.
 */
export async function verifyOfflineTicket(
    qrRaw: string,
    eventId: string,
    gateId: string,
): Promise<OfflineVerifyResult> {
    // 1. Decode QR
    const payload = decodeQR(qrRaw);
    if (!payload) {
        return { result: 'invalid', reason: 'Невалидный QR-код' };
    }

    // 2. Load cache meta (gatePubkey, policy)
    const meta = await getCacheMeta(eventId);
    if (!meta) {
        return { result: 'blocked', reason: 'Нет офлайн кеша. Нужна сеть.' };
    }

    // 3. Check cache staleness (2h validity)
    if (new Date(meta.validUntil) < new Date()) {
        return { result: 'blocked', reason: 'Кеш устарел (>2ч). Нужна сеть для синхронизации.' };
    }

    // 4. Verify Ed25519 signature
    if (meta.gatePubkey) {
        const sigValid = verifySignature(payload, meta.gatePubkey);
        if (!sigValid) {
            await queueScanLog({ ticketId: payload.tid, gateId, result: 'invalid', scannedAt: new Date().toISOString() });
            return { result: 'bad_signature', reason: 'Недействительная подпись' };
        }
    }

    // 5. Check expiration
    if (isExpired(payload)) {
        await queueScanLog({ ticketId: payload.tid, gateId, result: 'invalid', scannedAt: new Date().toISOString() });
        return { result: 'expired', reason: 'QR-код просрочен' };
    }

    // 6. Check nonce replay
    const nonceUsed = await checkAndAddNonce(eventId, payload.non);
    if (nonceUsed) {
        await queueScanLog({ ticketId: payload.tid, gateId, result: 'invalid', scannedAt: new Date().toISOString() });
        return { result: 'invalid', reason: 'Повторное сканирование (replay)' };
    }

    // 7. Check event match
    if (payload.eid !== eventId) {
        return { result: 'invalid', reason: 'QR от другого мероприятия' };
    }

    // 8. Lookup ticket in local cache
    const ticketsRaw = await AsyncStorage.getItem(KEY_TICKETS + eventId);
    if (!ticketsRaw) {
        return { result: 'not_found', reason: 'Билет не найден в офлайн кеше' };
    }

    const tickets: Record<string, OfflineTicketDto & { localEntryCount: number }> = JSON.parse(ticketsRaw);
    const ticket = tickets[payload.tid];

    if (!ticket) {
        return { result: 'not_found', reason: 'Билет не найден в офлайн кеше' };
    }

    // 9. Check ticket status
    if (ticket.status !== 'active') {
        await queueScanLog({ ticketId: payload.tid, gateId, result: 'used', scannedAt: new Date().toISOString() });
        return { result: 'used', reason: `Статус билета: ${ticket.status}` };
    }

    // 10. Check wallet match
    if (payload.wal !== ticket.ownerWallet) {
        return { result: 'invalid', reason: 'Несовпадение кошелька' };
    }

    // 11. Check entry count
    const totalEntries = ticket.entryCount + ticket.localEntryCount;
    if (ticket.maxEntries > 0 && totalEntries >= ticket.maxEntries) {
        await queueScanLog({ ticketId: payload.tid, gateId, result: 'used', scannedAt: new Date().toISOString() });
        return { result: 'used', reason: `Лимит входов: ${totalEntries}/${ticket.maxEntries}` };
    }

    // 12. Apply offline policy
    const policy = meta.offlinePolicy;

    switch (policy) {
        case 'block':
            return { result: 'blocked', reason: 'Офлайн вход запрещён для этого мероприятия' };

        case 'pessimistic':
            if (ticket.maxEntries === 1) {
                return { result: 'blocked', reason: 'Одноразовый билет заблокирован в офлайн-режиме' };
            }
            break; // fall through to allow

        case 'optimistic':
            break; // allow all
    }

    // ✅ offline_valid — update local count + queue log
    ticket.localEntryCount++;
    tickets[payload.tid] = ticket;
    await AsyncStorage.setItem(KEY_TICKETS + eventId, JSON.stringify(tickets));

    await queueScanLog({
        ticketId: payload.tid,
        gateId,
        result: 'offline_valid',
        scannedAt: new Date().toISOString(),
    });

    const entryNumber = totalEntries + 1;
    return {
        result: 'offline_valid',
        ticketType: ticket.ticketType,
        maxEntries: ticket.maxEntries,
        entryNumber,
    };
}

// ─── Scan Log Queue ───────────────────────────────────────────

export async function queueScanLog(log: OfflineScanLog): Promise<void> {
    const raw = await AsyncStorage.getItem(KEY_SCAN_LOGS);
    const logs: OfflineScanLog[] = raw ? JSON.parse(raw) : [];
    logs.push(log);
    await AsyncStorage.setItem(KEY_SCAN_LOGS, JSON.stringify(logs));
}

export async function getPendingScanLogs(): Promise<OfflineScanLog[]> {
    const raw = await AsyncStorage.getItem(KEY_SCAN_LOGS);
    return raw ? JSON.parse(raw) : [];
}

async function getPendingLogCount(): Promise<number> {
    const logs = await getPendingScanLogs();
    return logs.length;
}

// ─── Auto Sync (on reconnect) ─────────────────────────────────

/**
 * Called when NetInfo detects isConnected === true.
 * 1. Flush offline scan logs to backend
 * 2. Delta sync tickets
 */
export async function autoSync(
    eventId: string,
): Promise<{ synced: number; conflicts: number; deltaTickets: number }> {
    let synced = 0;
    let conflicts = 0;
    let deltaTickets = 0;

    try {
        // 1. Flush pending scan logs
        const logs = await getPendingScanLogs();
        if (logs.length > 0) {
            const result = await flushOfflineScans(eventId, logs);
            synced = result.synced;
            conflicts = result.conflicts.length;

            // Clear flushed logs
            await AsyncStorage.removeItem(KEY_SCAN_LOGS);
        }

        // 2. Delta sync tickets
        const meta = await getCacheMeta(eventId);
        if (meta) {
            const delta = await fetchTicketsDelta(eventId, meta.syncVersion);

            if (delta.tickets.length > 0) {
                const ticketsRaw = await AsyncStorage.getItem(KEY_TICKETS + eventId);
                const tickets = ticketsRaw ? JSON.parse(ticketsRaw) : {};

                for (const t of delta.tickets) {
                    tickets[t.ticketId] = { ...t, localEntryCount: 0 };
                }

                await AsyncStorage.setItem(KEY_TICKETS + eventId, JSON.stringify(tickets));
                deltaTickets = delta.tickets.length;
            }

            // Update meta
            meta.syncVersion = delta.syncVersion;
            meta.lastSyncAt = new Date().toISOString();
            meta.validUntil = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
            await AsyncStorage.setItem(KEY_META + eventId, JSON.stringify(meta));
        }
    } catch (err) {
        console.warn('[OfflineService] Auto sync failed:', err);
    }

    return { synced, conflicts, deltaTickets };
}

// ─── Helpers ──────────────────────────────────────────────────

async function getCacheMeta(eventId: string): Promise<CacheMeta | null> {
    const raw = await AsyncStorage.getItem(KEY_META + eventId);
    return raw ? JSON.parse(raw) : null;
}

async function checkAndAddNonce(eventId: string, nonce: string): Promise<boolean> {
    const raw = await AsyncStorage.getItem(KEY_NONCES + eventId);
    const nonces: string[] = raw ? JSON.parse(raw) : [];

    if (nonces.includes(nonce)) {
        return true; // already used
    }

    nonces.push(nonce);
    // Keep only last 1000 nonces to prevent memory growth
    if (nonces.length > 1000) {
        nonces.splice(0, nonces.length - 1000);
    }

    await AsyncStorage.setItem(KEY_NONCES + eventId, JSON.stringify(nonces));
    return false;
}

export async function getSyncStatus(eventId: string): Promise<SyncStatus> {
    const meta = await getCacheMeta(eventId);
    const pendingLogs = await getPendingLogCount();
    const ticketsRaw = await AsyncStorage.getItem(KEY_TICKETS + eventId);
    const ticketCount = ticketsRaw ? Object.keys(JSON.parse(ticketsRaw)).length : 0;

    return {
        ticketCount,
        pendingLogs,
        lastSyncAt: meta?.lastSyncAt || null,
        validUntil: meta?.validUntil || null,
        isStale: meta ? new Date(meta.validUntil) < new Date() : true,
    };
}
