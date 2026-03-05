import slugify from 'slugify';
import { randomBytes } from 'crypto';

/**
 * Generate a URL-friendly slug from a title.
 *
 * Process:
 *  1. slugify: transliterate Cyrillic → lowercase → hyphens
 *  2. append 6-char hex suffix for uniqueness
 *
 * Example: "Almaty Tech Conference 2026" → "almaty-tech-conference-2026-a1b2c3"
 * Example: "Концерт Кайрата Нуртаса"   → "koncert-kajrata-nurtasa-d4e5f6"
 */
export function generateSlug(title: string): string {
    const base = slugify(title, {
        lower: true,
        strict: true,
        locale: 'ru',
    });

    const suffix = randomBytes(3).toString('hex'); // 6 hex chars

    // Guard: if title slugifies to empty (e.g. emoji-only), use "event" as base
    const safeBase = base || 'event';
    return `${safeBase}-${suffix}`;
}
