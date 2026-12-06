import '@fontsource-variable/inter';
import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: { default: 'Flowera', template: '%s | Flowera' },
  description: 'Flowera Plattform',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de-CH" data-theme="light">
      <body className="min-h-screen">
        <a href="#inhalt" className="sr-only z-50 rounded bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          Zum Inhalt springen
        </a>
        {children}
      </body>
    </html>
  );
}
