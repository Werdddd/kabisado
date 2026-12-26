import type { Metadata, Viewport } from 'next';
import { Grandstander, Nunito } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const display = Grandstander({ subsets: ['latin'], weight: ['700', '800'], variable: '--display' });
const body = Nunito({ subsets: ['latin', 'latin-ext'], weight: ['500', '700', '800'], variable: '--body' });

const description = 'A two-player game about how well you really know each other, for couples and family. One answers in secret, the other guesses and bets.';

export const metadata: Metadata = {
  title: 'Kabisado',
  description,
  openGraph: { title: 'Kabisado: Kilala mo ba talaga?', description, type: 'website' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffd23f' },
    { media: '(prefers-color-scheme: dark)', color: '#10301f' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The game sets data-mood here as the theme changes.
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
