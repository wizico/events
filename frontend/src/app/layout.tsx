import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Inter } from 'next/font/google';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { AuthErrorToast } from '@/components/ui/AuthErrorToast';
import { ToastProvider } from '@/components/ui/Toast';
import { GTMDataLayer } from '@/components/analytics/GTMDataLayer';
import { API_URL, BASE_URL } from '@/lib/config';
import '@/styles/globals.css';

// C1 fix: parse API host at module level with error guard
const apiHost = (() => {
  try { return new URL(API_URL).origin; }
  catch { return ''; }
})();

const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: 'Билеты на мероприятия — WIZICO Events',
    template: '%s | WIZICO Events',
  },
  description:
    'Покупайте билеты на концерты, спорт, выставки. Цифровые билеты с защитой от подделок.',
  alternates: {
    canonical: BASE_URL,
  },
  openGraph: {
    title: 'WIZICO Events — Билеты на мероприятия',
    description: 'Цифровые билеты с защитой от подделок',
    type: 'website',
    locale: 'ru_RU',
    images: [{ url: '/og-default.jpg', width: 1200, height: 630, alt: 'WIZICO Events' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WIZICO Events — Билеты на мероприятия',
    description: 'Цифровые билеты с защитой от подделок. Покупайте билеты на концерты, спорт, выставки.',
    images: ['/og-default.jpg'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" data-theme="light" className={inter.variable}>
      <head>
        {apiHost && (
          <>
            <link rel="preconnect" href={apiHost} />
            <link rel="dns-prefetch" href={apiHost} />
          </>
        )}
      </head>
      <body>
        <Header />
        <Suspense fallback={null}>
          <AuthErrorToast />
        </Suspense>
        <main>{children}</main>
        <Footer />
        <ToastProvider />
        <GTMDataLayer />
      </body>
    </html>
  );
}
