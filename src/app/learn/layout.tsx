import type { ReactNode } from 'react';
import { MarketingLayout } from '@/components/marketing/marketing-layout';

/**
 * /learn — LeadReach AI University (public, no auth).
 * Reuses the marketing shell for consistent navigation; the Learn wheel
 * trigger hides itself inside /learn (the university is already open).
 */
export default function LearnLayout({ children }: { children: ReactNode }) {
  return <MarketingLayout>{children}</MarketingLayout>;
}
