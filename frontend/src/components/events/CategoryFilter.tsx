'use client';

import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import styles from './CategoryFilter.module.css';

const CATEGORY_KEYS = ['', 'concerts', 'sports', 'exhibitions', 'education'] as const;

export function CategoryFilter() {
    const t = useTranslations('catalog.filter');
    const router = useRouter();
    const searchParams = useSearchParams();
    const active = searchParams.get('category') ?? '';

    const handleClick = useCallback(
        (category: string) => {
            const params = new URLSearchParams(searchParams.toString());
            if (category) {
                params.set('category', category);
            } else {
                params.delete('category');
            }
            params.delete('page');
            router.push(`/?${params.toString()}`, { scroll: false });
        },
        [router, searchParams],
    );

    // Translation key mapping for category values
    const labelKey = (value: string): string => {
        if (!value) return 'all';
        return value;
    };

    return (
        <div
            className={styles.wrapper}
            role="group"
            aria-label={t('ariaLabel')}
            id="category-filter"
        >
            {CATEGORY_KEYS.map((cat) => (
                <button
                    key={cat}
                    className={`${styles.pill} ${active === cat ? styles.active : ''}`}
                    onClick={() => handleClick(cat)}
                    aria-pressed={active === cat}
                    id={`filter-${cat || 'all'}`}
                >
                    {t(labelKey(cat))}
                </button>
            ))}
        </div>
    );
}
