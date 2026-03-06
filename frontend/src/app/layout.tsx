import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Inter } from 'next/font/google';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { AuthErrorToast } from '@/components/ui/AuthErrorToast';
import { BASE_URL } from '@/lib/config';
import '@/styles/globals.css';

const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: 'Билеты на мероприятия — SolanaTickets',
    template: '%s | SolanaTickets',
  },
  description:
    'Покупайте билеты на концерты, спорт, выставки. NFT-билеты с защитой от подделок.',
  openGraph: {
    title: 'SolanaTickets — Билеты на мероприятия',
    description: 'NFT-билеты с защитой от подделок',
    type: 'website',
    locale: 'ru_RU',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" data-theme="dark" className={inter.variable}>
      <body>
        <Header />
        <Suspense fallback={null}>
          <AuthErrorToast />
        </Suspense>
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
