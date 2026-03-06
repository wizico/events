import { Injectable, Inject, Logger, BadRequestException, ConflictException, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { ScanLogBufferService } from './scan-log-buffer.service';
import { TicketCacheService, CachedTicket } from './ticket-cache.service';
import { ScanGateway, ScanEventData } from '../scan-logs/scan.gateway';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { randomUUID } from 'crypto';

// ─── QR Payload Interface ─────────────────────────────────────

export interface TicketQRPayload {
    v: number;
    eid: string;
    tid: string;
    mint: string;
    wal: string;
    exp: number;
    non: string;
    sig: string;
}

// ─── Verify Result Types ──────────────────────────────────────

export interface VerifyResultValid {
    result: 'valid';
    ticket: {
        id: string;
        type: string;
        seat: string | null;
        ownerWallet: string;
        entryCount: number;
        maxEntries: number;
    };
    event: {
        id: string;
        title: string;
    };
    scanId: string;
}

export interface VerifyResultInvalid {
    result: 'invalid' | 'used' | 'expired' | 'revoked';
    reason: string;
    scanId: string;
}

export type VerifyResult = VerifyResultValid | VerifyResultInvalid;

// ─── Ticket row from optimistic UPDATE RETURNING ──────────────

interface TicketRow {
    id: string;
    event_id: string;
    type_id: string;
    mint_address: string;
    owner_wallet: string;
    status: string;
    entry_count: number;
    used_at: Date | null;
}

// (TicketType fields are inlined via JOIN into TicketRow)

interface EventRow {
    id: string;
    title: string;
    status: string;
    gate_pubkey: string | null;
}

// ─── Service ──────────────────────────────────────────────────

@Injectable()
export class VerifyService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(VerifyService.name);

    /** In-memory nonce map: nonce → expiration timestamp (ms). Per-entry TTL. */
    private usedNonces = new Map<string, number>();
    private nonceCleanupTimer: ReturnType<typeof setInterval>;

    /** Nonce TTL matches QR TTL (5 minutes) */
    private readonly NONCE_TTL_MS = 5 * 60 * 1000;
    /** Cleanup interval: sweep expired entries every 60s */
    private readonly NONCE_CLEANUP_INTERVAL_MS = 60 * 1000;

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(ScanLogBufferService) private readonly scanLogBuffer: ScanLogBufferService,
        @Inject(ConfigService) private readonly config: ConfigService,
        @Inject(ScanGateway) private readonly scanGateway: ScanGateway,
        @Inject(TicketCacheService) private readonly ticketCache: TicketCacheService,
    ) { }

    onModuleInit(): void {
        // Periodically sweep expired nonces (every 60s)
        this.nonceCleanupTimer = setInterval(() => {
            const now = Date.now();
            let swept = 0;
            for (const [nonce, expiresAt] of this.usedNonces) {
                if (expiresAt <= now) {
                    this.usedNonces.delete(nonce);
                    swept++;
                }
            }
            if (swept > 0) {
                this.logger.debug(`Swept ${swept} expired nonce(s), ${this.usedNonces.size} remaining`);
            }
        }, this.NONCE_CLEANUP_INTERVAL_MS);
    }

    onModuleDestroy(): void {
        clearInterval(this.nonceCleanupTimer);
    }

    // ─── Public API ───────────────────────────────────────────

    /**
     * POST /verify — atomic verify + mark-used
     */
    async verify(payload: string, gateId: string | null, ip: string | null): Promise<VerifyResult> {
        return this.performVerify(payload, gateId, ip, false);
    }

    /**
     * POST /verify/dry-run — verify without state change
     */
    async dryRun(payload: string, gateId: string | null, ip: string | null): Promise<VerifyResult> {
        return this.performVerify(payload, gateId, ip, true);
    }

    // ─── Core Verification Logic ──────────────────────────────

    private async performVerify(
        payloadBase64: string,
        gateId: string | null,
        ip: string | null,
        dryRun: boolean,
    ): Promise<VerifyResult> {
        const scanId = randomUUID();
        let decoded: TicketQRPayload;

        // ── Step 1: Decode Base64 → JSON ──────────────────────
        try {
            const json = Buffer.from(payloadBase64, 'base64').toString('utf-8');
            decoded = JSON.parse(json);
        } catch {
            return this.invalidResult(scanId, 'invalid', 'Invalid QR payload: failed to decode', {
                gateId, ip, payloadRaw: null, eventId: null, ticketId: null,
            });
        }

        // ── Step 2: Check version ─────────────────────────────
        if (decoded.v !== 1) {
            return this.invalidResult(scanId, 'invalid', `Unsupported QR version: ${decoded.v}`, {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        // ── Step 3: Check expiration ──────────────────────────
        const nowSec = Math.floor(Date.now() / 1000);
        if (decoded.exp <= nowSec) {
            return this.invalidResult(scanId, 'invalid', 'QR expired', {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        // ── Step 4: Verify Ed25519 signature ──────────────────
        // We need the event's gate_pubkey to verify — fetch it first
        const events: EventRow[] = await (this.prisma as any).$queryRaw`
      SELECT id, title, status, gate_pubkey
      FROM events
      WHERE id = ${decoded.eid}
      LIMIT 1
    `;

        if (events.length === 0) {
            return this.invalidResult(scanId, 'invalid', 'Event not found', {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        const event = events[0];

        if (!event.gate_pubkey) {
            return this.invalidResult(scanId, 'invalid', 'Event has no gate public key', {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        // Verify signature
        const { sig, ...message } = decoded;
        const messageBytes = Buffer.from(JSON.stringify(message));

        let signatureBytes: Uint8Array;
        try {
            signatureBytes = bs58.decode(sig);
        } catch {
            return this.invalidResult(scanId, 'invalid', 'Invalid signature encoding', {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        let gatePubkeyBytes: Uint8Array;
        try {
            gatePubkeyBytes = bs58.decode(event.gate_pubkey);
        } catch {
            return this.invalidResult(scanId, 'invalid', 'Invalid gate public key', {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        const sigValid = nacl.sign.detached.verify(messageBytes, signatureBytes, gatePubkeyBytes);
        if (!sigValid) {
            return this.invalidResult(scanId, 'invalid', 'Bad signature', {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        // ── Step 5: Check nonce (anti-replay) ─────────────────
        const nonceEntry = this.usedNonces.get(decoded.non);
        if (nonceEntry !== undefined && nonceEntry > Date.now()) {
            return this.invalidResult(scanId, 'invalid', 'Replay detected: nonce already used', {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        // ── Step 6: Check event status ────────────────────────
        if (event.status !== 'active') {
            return this.invalidResult(scanId, 'invalid', `Event is not active (status: ${event.status})`, {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        // ── Step 7+: ATOMIC DB transaction ────────────────────
        if (dryRun) {
            return this.dryRunCheck(decoded, event, scanId, gateId, ip);
        }

        return this.atomicVerify(decoded, event, scanId, gateId, ip);
    }

    // ─── Dry Run (no state change) ────────────────────────────

    private async dryRunCheck(
        decoded: TicketQRPayload,
        event: EventRow,
        scanId: string,
        gateId: string | null,
        ip: string | null,
    ): Promise<VerifyResult> {
        // Read ticket without lock
        const tickets: (TicketRow & { type_name: string; max_entries: number })[] = await (this.prisma as any).$queryRaw`
      SELECT t.id, t.event_id, t.type_id, t.mint_address, t.owner_wallet,
             t.status, t.entry_count, t.used_at,
             tt.name as type_name, tt.max_entries
      FROM tickets t
      JOIN ticket_types tt ON t.type_id = tt.id
      WHERE t.id = ${decoded.tid}
      LIMIT 1
    `;

        if (tickets.length === 0) {
            return this.invalidResult(scanId, 'invalid', 'Ticket not found', {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        const ticket = tickets[0];
        const checkResult = this.checkTicket(ticket, decoded, event);

        if (checkResult) {
            return this.invalidResult(scanId, checkResult.result, checkResult.reason, {
                gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
            });
        }

        return {
            result: 'valid',
            ticket: {
                id: ticket.id,
                type: ticket.type_name,
                seat: null,
                ownerWallet: ticket.owner_wallet,
                entryCount: ticket.entry_count,
                maxEntries: ticket.max_entries,
            },
            event: { id: event.id, title: event.title },
            scanId,
        };
    }

    // ─── Optimistic Verify + Mark Used ─────────────────────────

    private async atomicVerify(
        decoded: TicketQRPayload,
        event: EventRow,
        scanId: string,
        gateId: string | null,
        ip: string | null,
    ): Promise<VerifyResult> {
        try {
            // ── Step 1: Read ticket (cache-aside) ─────────────────
            let ticket: (TicketRow & { type_name: string; max_entries: number }) | null = null;

            // Try Redis cache first
            const cached = await this.ticketCache.getTicket(decoded.tid);
            if (cached) {
                ticket = cached as TicketRow & { type_name: string; max_entries: number };
            } else {
                // Cache miss → DB read (no lock)
                const tickets: (TicketRow & { type_name: string; max_entries: number })[] = await (this.prisma as any).$queryRaw`
                    SELECT t.id, t.event_id, t.type_id, t.mint_address, t.owner_wallet,
                           t.status, t.entry_count, t.used_at,
                           tt.name as type_name, tt.max_entries
                    FROM tickets t
                    JOIN ticket_types tt ON t.type_id = tt.id
                    WHERE t.id = ${decoded.tid}
                    LIMIT 1
                `;

                if (tickets.length > 0) {
                    ticket = tickets[0];
                    // Populate cache for subsequent reads
                    await this.ticketCache.setTicket(ticket as CachedTicket);
                }
            }

            if (!ticket) {
                return this.invalidResult(scanId, 'invalid', 'Ticket not found', {
                    gateId, ip, payloadRaw: decoded, eventId: decoded.eid, ticketId: decoded.tid,
                });
            }

            // ── Step 2: Pre-flight checks (in memory) ─────────────
            const checkResult = this.checkTicket(ticket, decoded, event);

            if (checkResult) {
                this.logScan(scanId, decoded.tid, decoded.eid, gateId, checkResult.result, checkResult.reason, decoded, ip);

                this.scanGateway.emitScan(decoded.eid, {
                    result: checkResult.result,
                    gateId: gateId ?? null,
                    ticketType: ticket.type_name,
                    timestamp: new Date().toISOString(),
                }).catch((err) => this.logger.error(`WS emit failed: ${err}`));

                return {
                    result: checkResult.result,
                    reason: checkResult.reason,
                    scanId,
                } as VerifyResultInvalid;
            }

            // ── Step 3: Optimistic UPDATE (no row lock) ───────────
            // Single atomic UPDATE ... WHERE status='active' RETURNING *
            // If another request already changed the status, RETURNING is empty → conflict
            const updated: (TicketRow & { type_name: string; max_entries: number })[] = await (this.prisma as any).$queryRaw`
                UPDATE tickets
                SET entry_count = tickets.entry_count + 1,
                    status = CASE
                        WHEN tt.max_entries > 0 AND tickets.entry_count + 1 >= tt.max_entries THEN 'used'
                        ELSE tickets.status
                    END,
                    used_at = CASE
                        WHEN tt.max_entries > 0 AND tickets.entry_count + 1 >= tt.max_entries THEN NOW()
                        ELSE tickets.used_at
                    END,
                    updated_at = NOW()
                FROM ticket_types tt
                WHERE tickets.id = ${decoded.tid}
                  AND tickets.status = 'active'
                  AND tickets.type_id = tt.id
                RETURNING tickets.id, tickets.event_id, tickets.type_id, tickets.mint_address,
                          tickets.owner_wallet, tickets.status, tickets.entry_count,
                          tickets.used_at, tt.name as type_name, tt.max_entries
            `;

            if (updated.length === 0) {
                // Concurrent scan conflict or ticket no longer active
                this.logScan(scanId, decoded.tid, decoded.eid, gateId, 'used', 'Concurrent scan conflict', decoded, ip);
                throw new ConflictException('Ticket already used or concurrent scan conflict');
            }

            const result = updated[0];

            // ── Step 4: Post-update housekeeping ──────────────────
            // Mark nonce as used (with TTL)
            this.usedNonces.set(decoded.non, Date.now() + this.NONCE_TTL_MS);

            // Invalidate cache (ticket state changed)
            await this.ticketCache.invalidate(decoded.tid);

            // Log the successful scan (async via buffer)
            this.logScan(scanId, decoded.tid, decoded.eid, gateId, 'valid', null, decoded, ip);

            // WebSocket broadcast
            this.scanGateway.emitScan(decoded.eid, {
                result: 'valid',
                gateId: gateId ?? null,
                ticketType: result.type_name,
                timestamp: new Date().toISOString(),
            }).catch((err) => this.logger.error(`WS emit failed: ${err}`));

            return {
                result: 'valid',
                ticket: {
                    id: result.id,
                    type: result.type_name,
                    seat: null,
                    ownerWallet: result.owner_wallet,
                    entryCount: result.entry_count,
                    maxEntries: result.max_entries,
                },
                event: { id: event.id, title: event.title },
                scanId,
            } as VerifyResultValid;
        } catch (error) {
            if (error instanceof ConflictException) throw error;
            this.logger.error(`Verify failed: ${error}`, (error as Error).stack);
            throw new BadRequestException('Verification failed due to internal error');
        }
    }

    // ─── Ticket Checks (shared between verify and dry-run) ────

    private checkTicket(
        ticket: TicketRow & { type_name: string; max_entries: number },
        decoded: TicketQRPayload,
        event: EventRow,
    ): { result: 'invalid' | 'used' | 'expired' | 'revoked'; reason: string } | null {
        // Check event_id matches
        if (ticket.event_id !== decoded.eid) {
            return { result: 'invalid', reason: 'Event ID mismatch' };
        }

        // Check ticket status
        if (ticket.status === 'used') {
            const usedInfo = ticket.used_at ? ` at ${ticket.used_at.toISOString()}` : '';
            return { result: 'used', reason: `Ticket already used${usedInfo}` };
        }
        if (ticket.status === 'revoked') {
            return { result: 'revoked', reason: 'Ticket has been revoked' };
        }
        if (ticket.status === 'expired') {
            return { result: 'expired', reason: 'Ticket has expired' };
        }
        if (ticket.status !== 'active') {
            return { result: 'invalid', reason: `Invalid ticket status: ${ticket.status}` };
        }

        // Check wallet matches owner
        if (decoded.wal !== ticket.owner_wallet) {
            return { result: 'invalid', reason: 'Wallet mismatch' };
        }

        // Check entry_count < max_entries
        if (ticket.max_entries > 0 && ticket.entry_count >= ticket.max_entries) {
            return { result: 'used', reason: `Max entries reached (${ticket.max_entries})` };
        }

        return null; // All checks passed
    }

    // ─── Scan Log Helper ──────────────────────────────────────

    private logScan(
        scanId: string,
        ticketId: string | null,
        eventId: string,
        gateId: string | null,
        result: string,
        reason: string | null,
        payload: TicketQRPayload | null,
        ip: string | null,
    ): void {
        this.scanLogBuffer.push({
            id: scanId,
            ticketId,
            eventId,
            gateId,
            result,
            reason,
            payloadRaw: payload as unknown as Record<string, unknown> | null,
            ipAddress: ip,
            scannedAt: new Date(),
        });
    }

    // ─── Invalid Result Helper ────────────────────────────────

    private invalidResult(
        scanId: string,
        result: 'invalid' | 'used' | 'expired' | 'revoked',
        reason: string,
        logCtx: {
            gateId: string | null;
            ip: string | null;
            payloadRaw: TicketQRPayload | null;
            eventId: string | null;
            ticketId: string | null;
        },
    ): VerifyResultInvalid {
        // Log even invalid attempts (for audit)
        if (logCtx.eventId) {
            this.logScan(
                scanId,
                logCtx.ticketId ?? null,
                logCtx.eventId,
                logCtx.gateId,
                result,
                reason,
                logCtx.payloadRaw,
                logCtx.ip,
            );
        }

        return { result, reason, scanId };
    }
}
