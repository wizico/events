/**
 * JWT payload interface — single source of truth.
 * Lives in common/ because it's used by guards, decorators,
 * and the auth module — avoids circular dependency.
 *
 * Supports two roles:
 * - organizer: has organizerId, manages events/tickets
 * - attendee: has ticketId, can view own ticket + QR
 */
export interface JwtPayload {
    organizerId: string;
    wallet: string;
    /** Attendee-only: the ticket this JWT grants access to */
    ticketId?: string;
    /** Role discrimination: 'organizer' (default) or 'attendee' */
    role?: 'organizer' | 'attendee';
}
