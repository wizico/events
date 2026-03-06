import type { MetadataRoute } from 'next';
import { fetchEvents } from '@/lib/api';
import { BASE_URL } from '@/lib/config';

// M6: Paginate through all events for complete sitemap
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const entries: MetadataRoute.Sitemap = [
        {
            url: BASE_URL,
            lastModified: new Date(),
            changeFrequency: 'hourly',
            priority: 1,
        },
    ];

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
                    entries.push({
                        url: `${BASE_URL}/events/${event.slug}`,
                        lastModified: new Date(),
                        changeFrequency: 'daily',
                        priority: 0.8,
                    });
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
