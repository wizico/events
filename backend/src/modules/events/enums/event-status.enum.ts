/**
 * Event status enum — single source of truth for event lifecycle states.
 *
 * State machine:
 *   draft → active → completed
 *   draft → cancelled
 *   active → cancelled
 */
export enum EventStatus {
    DRAFT = 'draft',
    ACTIVE = 'active',
    COMPLETED = 'completed',
    CANCELLED = 'cancelled',
}

export const EDITABLE_STATUSES = [EventStatus.DRAFT, EventStatus.ACTIVE];
