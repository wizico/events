import type { MetadataRoute } from 'next';
import { BASE_URL } from '@/lib/config';

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            {
                userAgent: '*',
                allow: '/',
                disallow: [
                    '/orders/',
                    '/my/',
                    '/ru/orders/',
                    '/ru/my/',
                    '/kz/orders/',
                    '/kz/my/',
                    '/en/orders/',
                    '/en/my/',
                    '/t/',
                ],
            },
        ],
        sitemap: `${BASE_URL}/sitemap.xml`,
    };
}
