/**
 * GET /api/email-ops/auth/session — who is signed in (401 when nobody).
 */

import { NextResponse } from 'next/server';

import { currentSession } from '@/lib/email-ops/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const session = await currentSession();
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    username: session.username,
    displayName: session.displayName,
    role: session.role,
    expiresAt: session.expiresAt.toISOString(),
  });
}
