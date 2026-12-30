import type { PageConfig } from 'next';
import Head from 'next/head';
import { BrandLinks, ContextBadge } from '@/components/badge';

export const config: PageConfig = { unstable_runtimeJS: false };

export default function NotFound() {
  return (
    <main className="lost">
      <Head><title>Page not found · Blood Browser</title><meta name="viewport" content="width=device-width, initial-scale=1" /></Head>
      <BrandLinks />
      <h1>Nobody has loaded <em>this page</em></h1>
      <p className="lead">There is nothing at this address.</p>
      <p className="buttons"><a className="pill" href="/">Home</a><a className="pill line" href="/docs">Read the docs</a></p>
      <ContextBadge />
    </main>
  );
}
