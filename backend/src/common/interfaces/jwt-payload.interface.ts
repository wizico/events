/**
 * JWT payload interface — single source of truth.
 * Lives in common/ because it's used by guards, decorators,
 * and the auth module — avoids circular dependency.
 */
export interface JwtPayload {
    organizerId: string;
    wallet: string;
}
