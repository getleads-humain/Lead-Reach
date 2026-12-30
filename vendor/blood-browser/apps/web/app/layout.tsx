import type { Metadata, Viewport } from 'next';
import { Analytics } from '@/components/analytics';
import { site, themeScript } from '@/lib/site';
import '@/styles/brand.css';

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: `%s · ${site.name}` },
  description: site.description,
  icons: '/brand/context-dev-app-icon.svg',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/rethink-sans.woff2" as="font" type="font/woff2" crossOrigin="" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <Analytics />
      </head>
      <body>{children}</body>
    </html>
  );
}
