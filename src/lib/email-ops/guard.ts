/**
 * Email Ops API — session guard
 * Every /api/email-ops/* route calls this; unauthenticated calls get a
 * plain 401 (the console redirects to /email-ops/login).
 */

import { NextResponse } from 'next/server';

import { currentSession, type FounderSession } from './auth';

export type EmailOpsGuard =
  | { ok: true; session: FounderSession }
  | { ok: false; response: NextResponse };

export async function requireEmailOpsSession(): Promise<EmailOpsGuard> {
  const session = await currentSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Founder session required.' },
        { status: 401 },
      ),
    };
  }
  return { ok: true, session };
}

export function clientIp(headers: Headers): string | undefined {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || undefined;
  return headers.get('x-real-ip') ?? undefined;
}
