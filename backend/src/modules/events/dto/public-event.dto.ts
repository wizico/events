// Decimal type alias — compatible with Prisma's Decimal
type DecimalLike = { toNumber(): number } | number | string | null;

import { localized } from '../../../common/utils/i18n.util';

/** Convert Prisma Decimal to number (null-safe) */
function decimalToNumber(value: DecimalLike | undefined): number | null {
    if (value === null || value === undefined) return null;
    return Number(value);
}

// ─── Interfaces ───────────────────────────────────────────────

export interface PublicTicketTypeDto {
    id: string;
    name: string;
    description: string | null;
    priceFiat: number | null;
    priceSol: number | null;
    currency: string;
    maxSupply: number | null;
    mintedCount: number;
    available: number | null;
    transferable: boolean;
    zones: Array<{
        sectionId: string;
        rowFrom: string | null;
        rowTo: string | null;
        seatFrom: number | null;
        seatTo: number | null;
    }>;
}

export interface PublicEventDto {
    id: string;
    title: string;
    slug: string | null;
    category: string | null;
    city: string | null;
    thumbnailUrl: string | null;
    imageUrl: string | null;
    startAt: Date;
    endAt: Date | null;
    venueName: string | null;
    venueId: string | null;
    minPrice: number | null;
    totalTickets: number;
    soldTickets: number;
    /** Search highlight snippet (only present when search query is used) */
    highlight?: string;
}

export interface PublicEventDetailDto extends PublicEventDto {
    description: string | null;
    address: string | null;
    ogImageUrl: string | null;
    organizer: {
        displayName: string | null;
    };
    ticketTypes: PublicTicketTypeDto[];
}

// ─── Mappers ──────────────────────────────────────────────────

type EventWithCounts = {
    id: string;
    title: string;
    titleKz?: string | null;
    titleEn?: string | null;
    slug: string | null;
    category: string | null;
    city: string | null;
    thumbnailUrl: string | null;
    imageUrl: string | null;
    startAt: Date;
    endAt: Date | null;
    venue: string | null;
    venueId?: string | null;
    description?: string | null;
    descriptionKz?: string | null;
    descriptionEn?: string | null;
    ticketTypes: Array<{
        id: string;
        name: string;
        description: string | null;
        priceFiat: DecimalLike;
        priceSol: DecimalLike;
        currency: string;
        maxSupply: number | null;
        mintedCount: number;
        transferable: boolean;
        sectionMappings?: Array<{
            sectionId: string;
            rowFrom: string | null;
            rowTo: string | null;
            seatFrom: number | null;
            seatTo: number | null;
        }>;
    }>;
};

/**
 * Map a Prisma Event (with ticketTypes) to a PublicEventDto.
 * Pass `lang` ('kz' | 'en') for localized title/description; defaults to Russian.
 */
export function toPublicEventDto(event: EventWithCounts, lang?: string): PublicEventDto {
    const prices = event.ticketTypes
        .map((tt) => decimalToNumber(tt.priceFiat))
        .filter((p): p is number => p !== null && p > 0);

    const totalTickets = event.ticketTypes.reduce(
        (sum, tt) => sum + (tt.maxSupply ?? 0),
        0,
    );
    const soldTickets = event.ticketTypes.reduce(
        (sum, tt) => sum + tt.mintedCount,
        0,
    );

    return {
        id: event.id,
        title: localized(event.title, event.titleKz, event.titleEn, lang),
        slug: event.slug,
        category: event.category,
        city: event.city,
        thumbnailUrl: event.thumbnailUrl,
        imageUrl: event.imageUrl,
        startAt: event.startAt,
        endAt: event.endAt,
        venueName: event.venue,
        venueId: event.venueId ?? null,
        minPrice: prices.length > 0 ? Math.min(...prices) : null,
        totalTickets,
        soldTickets,
    };
}

type EventDetail = EventWithCounts & {
    address: string | null;
    ogImageUrl: string | null;
    organizer: { displayName: string | null };
};

/**
 * Map a Prisma Event (with full relations) to a PublicEventDetailDto.
 * Pass `lang` ('kz' | 'en') for localized title/description; defaults to Russian.
 */
export function toPublicEventDetailDto(event: EventDetail, lang?: string): PublicEventDetailDto {
    const base = toPublicEventDto(event, lang);

    return {
        ...base,
        description: localized(event.description ?? null, event.descriptionKz, event.descriptionEn, lang),
        address: event.address,
        ogImageUrl: event.ogImageUrl,
        organizer: {
            displayName: event.organizer.displayName,
        },
        ticketTypes: event.ticketTypes.map((tt) => ({
            id: tt.id,
            name: tt.name,
            description: tt.description,
            priceFiat: decimalToNumber(tt.priceFiat),
            priceSol: decimalToNumber(tt.priceSol),
            currency: tt.currency,
            maxSupply: tt.maxSupply,
            mintedCount: tt.mintedCount,
            available: tt.maxSupply !== null ? tt.maxSupply - tt.mintedCount : null,
            transferable: tt.transferable,
            zones: (tt.sectionMappings ?? []).map(m => ({
                sectionId: m.sectionId,
                rowFrom: m.rowFrom ?? null,
                rowTo: m.rowTo ?? null,
                seatFrom: m.seatFrom ?? null,
                seatTo: m.seatTo ?? null,
            })),
        })),
    };
}
