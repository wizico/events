import type { Metadata } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import { routing, type Locale } from '@/i18n/routing';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { AuthErrorToast } from '@/components/ui/AuthErrorToast';
import { ToastProvider } from '@/components/ui/Toast';
import { GTMDataLayer } from '@/components/analytics/GTMDataLayer';
import { BASE_URL } from '@/lib/config';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';

type Props = Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>;

/** Map app locale → OpenGraph locale string */
const OG_LOCALE_MAP: Record<string, string> = {
  kz: 'kk_KZ',
  en: 'en_US',
  ru: 'ru_RU',
};

/** Pre-render all locale variants */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** Generate localized metadata */
export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'catalog.hero' });

  return {
    metadataBase: new URL(BASE_URL),
    title: {
      default: `${t('title')} — WIZICO Events`,
      template: '%s | WIZICO Events',
    },
    description: t('subtitle'),
    alternates: {
      canonical: `${BASE_URL}/${locale}`,
      languages: {
        ru: `${BASE_URL}/ru`,
        kk: `${BASE_URL}/kz`,
        en: `${BASE_URL}/en`,
      },
    },
    openGraph: {
      title: `WIZICO Events — ${t('title')}`,
      description: t('subtitle'),
      type: 'website',
      locale: OG_LOCALE_MAP[locale] ?? 'ru_RU',
      images: [{ url: '/og-default.jpg', width: 1200, height: 630, alt: 'WIZICO Events' }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `WIZICO Events — ${t('title')}`,
      description: t('subtitle'),
      images: ['/og-default.jpg'],
    },
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;

  // Validate locale
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // Enable static rendering
  setRequestLocale(locale);

  return (
    <NextIntlClientProvider locale={locale}>
      <Header />
      <Suspense fallback={null}>
        <AuthErrorToast />
      </Suspense>
      <main>{children}</main>
      <Footer />
      <ToastProvider />
      <GTMDataLayer />
    </NextIntlClientProvider>
  );
}
