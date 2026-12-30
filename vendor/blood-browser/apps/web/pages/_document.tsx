import { Head, Html, Main, NextScript } from 'next/document';
import { Analytics } from '@/components/analytics';
import { themeScript } from '@/lib/site';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <link rel="icon" href="/brand/context-dev-app-icon.svg" type="image/svg+xml" />
        <link rel="preload" href="/fonts/rethink-sans.woff2" as="font" type="font/woff2" crossOrigin="" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script src="/site.js" defer />
        <Analytics />
      </Head>
      <body><Main /><NextScript /></body>
    </Html>
  );
}
