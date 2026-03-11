import type { MetadataRoute } from 'next';
import { fetchEvents } from '@/lib/api';
import { BASE_URL } from '@/lib/config';
import { routing } from '@/i18n/routing';

const LOCALES = routing.locales; // ['ru', 'kz', 'en']

/** Build alternates map for a given path */
function buildAlternates(path: string): Record<string, string> {
    const languages: Record<string, string> = {};
    for (const locale of LOCALES) {
        // Map 'kz' locale to 'kk' language code for hreflang
        const langCode = locale === 'kz' ? 'kk' : locale;
        languages[langCode] = `${BASE_URL}/${locale}${path}`;
    }
    return languages;
}

// M6: Paginate through all events for complete sitemap with locale prefixes
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const entries: MetadataRoute.Sitemap = [];

    // Static pages
    const staticPaths = ['', '/register'];
    for (const path of staticPaths) {
        for (const locale of LOCALES) {
            entries.push({
                url: `${BASE_URL}/${locale}${path}`,
                lastModified: new Date(),
                changeFrequency: path === '' ? 'hourly' : 'monthly',
                priority: path === '' ? 1 : 0.5,
                alternates: { languages: buildAlternates(path) },
            });
        }
    }

    // Dynamic event pages
    try {
        const PAGE_SIZE = 100;
        let page = 1;
        let hasMore = true;

        while (hasMore) {
            const catalog = await fetchEvents({
                status: 'active',
                limit: PAGE_SIZE,
                page,
            });

            for (const event of catalog.data) {
                if (event.slug) {
                    const eventPath = `/events/${event.slug}`;
                    for (const locale of LOCALES) {
                        entries.push({
                            url: `${BASE_URL}/${locale}${eventPath}`,
                            lastModified: new Date(),
                            changeFrequency: 'daily',
                            priority: 0.8,
                            alternates: { languages: buildAlternates(eventPath) },
                        });
                    }
                }
            }

            hasMore = catalog.data.length === PAGE_SIZE;
            page++;

            // Safety: max 50 pages = 5000 events
            if (page > 50) break;
        }
    } catch {
        // API unavailable — return only static entries
    }

    return entries;
}
