'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import styles from './CategoryFilter.module.css';

// M12: TODO — categories should be fetched from backend or shared enum
const CATEGORIES = [
    { value: '', label: 'Все' },
    { value: 'concerts', label: 'Концерты' },
    { value: 'sports', label: 'Спорт' },
    { value: 'exhibitions', label: 'Выставки' },
    { value: 'education', label: 'Образование' },
] as const;

export function CategoryFilter() {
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
            // Reset page when changing category
            params.delete('page');
            router.push(`/?${params.toString()}`, { scroll: false });
        },
        [router, searchParams],
    );

    // M10: Changed from role="tablist"/"tab" to simple button group
    // since we don't implement full ARIA tab keyboard navigation (arrow keys).
    return (
        <div
            className={styles.wrapper}
            role="group"
            aria-label="Фильтр по категориям"
            id="category-filter"
        >
            {CATEGORIES.map((cat) => (
                <button
                    key={cat.value}
                    className={`${styles.pill} ${active === cat.value ? styles.active : ''}`}
                    onClick={() => handleClick(cat.value)}
                    aria-pressed={active === cat.value}
                    id={`filter-${cat.value || 'all'}`}
                >
                    {cat.label}
                </button>
            ))}
        </div>
    );
}
