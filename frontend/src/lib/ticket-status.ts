/**
 * Shared ticket status constants for the personal cabinet.
 * FIX C4: Extracted from duplicated code in ticket pages.
 */

import type { BadgeVariant } from '@/components/ui/Badge';

type TicketStatus = 'active' | 'used' | 'revoked' | 'expired';

export const STATUS_BADGE_MAP: Record<TicketStatus, BadgeVariant> = {
    active: 'active',
    used: 'completed',
    revoked: 'cancelled',
    expired: 'error',
};

export const STATUS_LABEL: Record<TicketStatus, string> = {
    active: 'Активный',
    used: 'Использован',
    revoked: 'Отменён',
    expired: 'Истёк',
};
