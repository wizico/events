/**
 * JWT payload interface — single source of truth.
 * Lives in common/ because it's used by guards, decorators,
 * and the auth module — avoids circular dependency.
 *
 * Supports roles:
 * - admin: full access, user management
 * - organizer: creates events, mints tickets
 * - scanner: scans QR at gates
 * - attendee: has ticketId, can view own ticket + QR
 */
export interface JwtPayload {
    organizerId: string;
    wallet: string;
    /** User ID from the users table (email-login) */
    userId?: string;
    /** Attendee-only: the ticket this JWT grants access to */
    ticketId?: string;
    /** Role discrimination */
    role?: 'organizer' | 'scanner' | 'attendee' | 'admin' | 'buyer';
    /** Whether the user's email is verified */
    emailVerified?: boolean;
    /** User email for display on reload */
    email?: string;
    /** User display name for display on reload */
    displayName?: string;
}
