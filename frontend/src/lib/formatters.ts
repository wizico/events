/**
 * Locale → Intl locale string mapping.
 */
const LOCALE_MAP: Record<string, string> = {
    ru: 'ru-RU',
    kz: 'kk-KZ',
    en: 'en-US',
};

function intlLocale(locale?: string): string {
    return LOCALE_MAP[locale ?? 'ru'] ?? 'ru-RU';
}

/**
 * Format a price in the given currency.
 * @example formatPrice(5000, 'KZT', 'ru') → '5 000 ₸'
 */
export function formatPrice(
    amount: number | null | undefined,
    currency = 'KZT',
    locale?: string,
): string {
    if (amount == null) return '—';

    const loc = intlLocale(locale);

    if (currency === 'KZT') {
        return `${amount.toLocaleString(loc)} ₸`;
    }

    if (currency === 'SOL') {
        return `${amount} SOL`;
    }

    return `${amount.toLocaleString(loc)} ${currency}`;
}

/**
 * Format an ISO date string to a human-readable date.
 * @example formatDate('2026-06-15T09:00:00Z', 'ru') → '15 июня 2026'
 */
export function formatDate(iso: string, locale?: string): string {
    const date = new Date(iso);
    return date.toLocaleDateString(intlLocale(locale), {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

/**
 * Format an ISO date string to a short date.
 * @example formatDateShort('2026-06-15T09:00:00Z', 'ru') → '15 июн'
 */
export function formatDateShort(iso: string, locale?: string): string {
    const date = new Date(iso);
    return date.toLocaleDateString(intlLocale(locale), {
        day: 'numeric',
        month: 'short',
    });
}

/**
 * Format an ISO date string to time only.
 * @example formatTime('2026-06-15T09:00:00Z', 'ru') → '09:00'
 */
export function formatTime(iso: string, locale?: string): string {
    const date = new Date(iso);
    return date.toLocaleTimeString(intlLocale(locale), {
        hour: '2-digit',
        minute: '2-digit',
    });
}

/**
 * Truncate a blockchain address.
 * @example truncateAddress('9WzDXtAWWM12345678') → '9WzDX...5678'
 */
export function truncateAddress(
    address: string,
    startChars = 5,
    endChars = 4,
): string {
    if (address.length <= startChars + endChars + 3) return address;
    return `${address.slice(0, startChars)}...${address.slice(-endChars)}`;
}
