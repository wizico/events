import { getRequestConfig } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
    const requested = await requestLocale;
    const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

    return {
        locale,
        messages: (await import(`./messages/${locale}.json`)).default,
        onError(error) {
            // Graceful fallback: log warning instead of crashing
            if (error.code === 'MISSING_MESSAGE') {
                console.warn(`[i18n] Missing key: ${error.message}`);
            } else {
                console.error('[i18n]', error);
            }
        },
        getMessageFallback({ namespace, key }) {
            // Fall back to showing the key path
            return namespace ? `${namespace}.${key}` : key;
        },
    };
});
