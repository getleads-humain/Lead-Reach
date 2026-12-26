/**
 * /comms-ops — the Agent Comms console (SMS + voice).
 * Founder-only (same session guard as the Email Ops console — redirects to
 * /email-ops/login when unauthenticated). Gives the founder one screen to
 * run the workforce's AgenticMail superpowers: capability status, per-agent
 * account provisioning, real SMS sending, agent-driven outbound voice calls
 * with the call-skill library, and the full mission feed.
 */

import { redirect } from 'next/navigation';

import CommsConsole from '@/components/comms-ops/console';
import { currentSession } from '@/lib/email-ops/auth';

export const dynamic = 'force-dynamic';

export default async function CommsOpsPage() {
  const session = await currentSession();
  if (!session) redirect('/email-ops/login');

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100">
      <CommsConsole session={{ username: session.username, displayName: session.displayName }} />
    </div>
  );
}
