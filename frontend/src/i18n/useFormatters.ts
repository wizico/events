import { useLocale } from 'next-intl';
import {
    formatDate as _formatDate,
    formatDateShort as _formatDateShort,
    formatTime as _formatTime,
    formatPrice as _formatPrice,
} from '@/lib/formatters';

/**
 * Client-side hook that auto-injects the current locale into all formatter
 * functions. Eliminates the need to manually thread locale through every call.
 *
 * Usage:
 * ```tsx
 * const { formatDate, formatPrice } = useFormatters();
 * <span>{formatDate(event.startAt)}</span>
 * ```
 */
export function useFormatters() {
    const locale = useLocale();

    return {
        formatDate: (iso: string) => _formatDate(iso, locale),
        formatDateShort: (iso: string) => _formatDateShort(iso, locale),
        formatTime: (iso: string) => _formatTime(iso, locale),
        formatPrice: (amount: number | null | undefined, currency?: string) =>
            _formatPrice(amount, currency, locale),
    };
}
