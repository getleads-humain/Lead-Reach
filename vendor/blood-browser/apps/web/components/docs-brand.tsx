'use client';
import { BrandLinks } from './badge';

/** The docs' brand: Context.dev's logo to Context.dev, the name back to the landing page, which isn't part of the docs' app. */
export function DocsBrand({ className }: { className?: string }) {
  return <BrandLinks className={['docs-brand', className].filter(Boolean).join(' ')} />;
}
