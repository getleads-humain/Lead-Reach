/**
 * POST /api/email-ops/auth/logout — revoke the founder session server-side
 * and clear the cookie.
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { db } from '@/lib/db';
import { EMAIL_OPS_COOKIE, revokeSession } from '@/lib/email-ops/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST() {
  const jar = await cookies();
  const token = jar.get(EMAIL_OPS_COOKIE)?.value;
  await revokeSession(token);
  await db.emailOpsLog
    .create({
      data: {
        agentSlug: 'system',
        action: 'logout',
        summary: 'Founder session closed',
        status: 'ok',
      },
    })
    .catch(() => undefined);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(EMAIL_OPS_COOKIE, '', { path: '/', maxAge: 0 });
  return response;
}
