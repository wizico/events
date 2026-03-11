import { Suspense } from 'react';
import { Inter } from 'next/font/google';
import { API_URL } from '@/lib/config';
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

/**
 * Root layout — minimal HTML shell.
 * All locale-aware content (Header, Footer, metadata, translations)
 * lives in src/app/[locale]/layout.tsx.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" data-theme="light" className={inter.variable} suppressHydrationWarning>
      <head>
        {apiHost && (
          <>
            <link rel="preconnect" href={apiHost} />
            <link rel="dns-prefetch" href={apiHost} />
          </>
        )}
      </head>
      <body>
        <Suspense fallback={null}>
          {children}
        </Suspense>
      </body>
    </html>
  );
}
