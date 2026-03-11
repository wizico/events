/**
 * Parse Accept-Language header to internal locale code.
 *
 * Supports:
 * - Standard ISO 639-1  : kk → 'kz', en → 'en', ru → 'ru'
 * - App convention       : kz → 'kz'
 * - Weighted preferences : 'kk-KZ,ru;q=0.9,en;q=0.8' → 'kz'
 *
 * Returns 'ru' as the default fallback.
 */
export function parseLang(acceptLanguage?: string): string {
    if (!acceptLanguage) return 'ru';
    const primary = acceptLanguage.split(',')[0]?.split(';')[0]?.trim().toLowerCase();
    if (!primary) return 'ru';
    if (primary.startsWith('kk') || primary.startsWith('kz')) return 'kz';
    if (primary.startsWith('en')) return 'en';
    return 'ru';
}

/**
 * Resolve a localized field with fallback to the default (Russian) value.
 *
 * @param defaultVal — default field value (Russian)
 * @param kz        — Kazakh translation (nullable)
 * @param en        — English translation (nullable)
 * @param lang      — requested language code ('kz' | 'en' | 'ru')
 * @returns the localized value, or defaultVal if translation is missing
 */
export function localized(defaultVal: string, kz?: string | null, en?: string | null, lang?: string): string;
export function localized(defaultVal: string | null, kz?: string | null, en?: string | null, lang?: string): string | null;
export function localized(defaultVal: string | null, kz?: string | null, en?: string | null, lang?: string): string | null {
    if (lang === 'kz' && kz) return kz;
    if (lang === 'en' && en) return en;
    return defaultVal;
}
