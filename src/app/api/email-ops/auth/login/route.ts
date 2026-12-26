/**
 * POST /api/email-ops/auth/login — founder login for the Email Ops Console.
 * Sets the HttpOnly session cookie on success. Rate-limited (5 fails / 15 min)
 * and every attempt is written to the EmailOpsLog audit ledger.
 */

import { NextResponse } from 'next/server';

import { EMAIL_OPS_COOKIE, login, sessionCookieOptions } from '@/lib/email-ops/auth';
import { clientIp } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  let body: { username?: string; password?: string };
  try {
    body = (await request.json()) as { username?: string; password?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const username = (body.username ?? '').trim();
  const password = body.password ?? '';
  if (!username || !password) {
    return NextResponse.json({ error: 'Username and password are required.' }, { status: 400 });
  }

  const result = await login(username, password, {
    ip: clientIp(request.headers),
    userAgent: request.headers.get('user-agent') ?? undefined,
  });

  if (!result.ok || !result.session) {
    return NextResponse.json(
      { error: result.error ?? 'Login failed.' },
      { status: 401 },
    );
  }

  const response = NextResponse.json({
    ok: true,
    username: result.session.username,
    displayName: result.session.displayName,
  });
  response.cookies.set(EMAIL_OPS_COOKIE, result.session.token, sessionCookieOptions(result.session.expiresAt));
  return response;
}
