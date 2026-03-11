'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import styles from './SearchBar.module.css';

/**
 * SearchBar — full-text search input for the event catalog.
 * - Debounce 300ms, min 2 characters
 * - Updates URL `?search=...` via router.replace (no history push)
 * - Clears `page` param on new search
 * - Keyboard Escape to clear
 */
export function SearchBar() {
    const t = useTranslations('catalog.search');
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const currentSearch = searchParams.get('search') ?? '';

    const [value, setValue] = useState(currentSearch);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // H3: counter-based guard to avoid race condition with rapid typing.
    // Increment on every programmatic URL update; useEffect only syncs when
    // the counters match (meaning URL changed externally, e.g. browser back).
    const updateCounter = useRef(0);
    const effectCounter = useRef(0);

    // Sync external URL changes (browser back/forward) into local state
    useEffect(() => {
        if (effectCounter.current < updateCounter.current) {
            effectCounter.current = updateCounter.current;
            return;
        }
        setValue(searchParams.get('search') ?? '');
    }, [searchParams]);

    const updateUrl = useCallback(
        (search: string) => {
            const params = new URLSearchParams(searchParams.toString());
            if (search.length >= 2) {
                params.set('search', search);
            } else {
                params.delete('search');
            }
            // Reset pagination on new search
            params.delete('page');
            const qs = params.toString();
            updateCounter.current += 1;
            const url = qs ? `${pathname}?${qs}` : pathname;
            router.replace(url, { scroll: false });
        },
        [router, pathname, searchParams],
    );

    const handleChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const newValue = e.target.value;
            setValue(newValue);

            if (debounceRef.current) clearTimeout(debounceRef.current);
            debounceRef.current = setTimeout(() => {
                updateUrl(newValue.trim());
            }, 300);
        },
        [updateUrl],
    );

    const handleClear = useCallback(() => {
        setValue('');
        if (debounceRef.current) clearTimeout(debounceRef.current);
        updateUrl('');
    }, [updateUrl]);

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent<HTMLInputElement>) => {
            if (e.key === 'Escape') {
                handleClear();
            }
        },
        [handleClear],
    );

    // Cleanup debounce on unmount
    useEffect(() => {
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, []);

    return (
        <div className={styles.wrapper} role="search">
            <svg
                className={styles.icon}
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
            </svg>
            <input
                id="search-events"
                type="search"
                className={styles.input}
                placeholder={t('placeholder')}
                aria-label={t('placeholder')}
                value={value}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
            />
            {value.length > 0 && (
                <button
                    type="button"
                    className={styles.clear}
                    onClick={handleClear}
                    aria-label={t('clear')}
                >
                    <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="M18 6 6 18" />
                        <path d="m6 6 12 12" />
                    </svg>
                </button>
            )}
        </div>
    );
}
