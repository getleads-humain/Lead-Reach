/**
 * /email-ops — the Email Operations Console (founder-only).
 * Server component: verifies the founder session server-side and redirects
 * to /email-ops/login when absent, then renders the client console.
 */

import { redirect } from 'next/navigation';

import EmailOpsConsole from '@/components/email-ops/console';
import { currentSession } from '@/lib/email-ops/auth';

export const dynamic = 'force-dynamic';

export default async function EmailOpsPage() {
  const session = await currentSession();
  if (!session) {
    redirect('/email-ops/login');
  }
  return (
    <EmailOpsConsole session={{ username: session.username, displayName: session.displayName }} />
  );
}
