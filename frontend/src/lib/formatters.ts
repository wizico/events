/**
 * Format a price in the given currency.
 * @example formatPrice(5000, 'KZT') → '5 000 ₸'
 */
export function formatPrice(
    amount: number | null | undefined,
    currency = 'KZT',
): string {
    if (amount == null) return '—';

    if (currency === 'KZT') {
        return `${amount.toLocaleString('ru-RU')} ₸`;
    }

    if (currency === 'SOL') {
        return `${amount} SOL`;
    }

    return `${amount.toLocaleString('ru-RU')} ${currency}`;
}

/**
 * Format an ISO date string to a human-readable date.
 * @example formatDate('2026-06-15T09:00:00Z') → '15 июня 2026'
 */
export function formatDate(iso: string): string {
    const date = new Date(iso);
    return date.toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

/**
 * Format an ISO date string to a short date.
 * @example formatDateShort('2026-06-15T09:00:00Z') → '15 июн'
 */
export function formatDateShort(iso: string): string {
    const date = new Date(iso);
    return date.toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'short',
    });
}

/**
 * Format an ISO date string to time only.
 * @example formatTime('2026-06-15T09:00:00Z') → '09:00'
 */
export function formatTime(iso: string): string {
    const date = new Date(iso);
    return date.toLocaleTimeString('ru-RU', {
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
