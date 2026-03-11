'use client';

import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing, type Locale } from '@/i18n/routing';
import styles from './LocaleSwitcher.module.css';

/**
 * Locale switcher — renders RU / KZ / EN buttons.
 * Navigates to the same page in the selected locale.
 */
export function LocaleSwitcher() {
    const t = useTranslations('common.locale');
    const locale = useLocale();
    const pathname = usePathname();
    const router = useRouter();

    function handleSwitch(newLocale: string) {
        router.replace(pathname, { locale: newLocale as Locale });
    }

    return (
        <div className={styles.switcher} role="group" aria-label="Language">
            {routing.locales.map((loc) => (
                <button
                    key={loc}
                    className={`${styles.btn} ${locale === loc ? styles.active : ''}`}
                    onClick={() => handleSwitch(loc)}
                    aria-pressed={locale === loc}
                    id={`locale-${loc}`}
                >
                    {t(loc)}
                </button>
            ))}
        </div>
    );
}
