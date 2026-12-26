/**
 * GET /api/agenticmail/status — full comms capability snapshot for the
 * founder console: env config, server health, provisioned accounts, SMS +
 * phone capability, call-skill library size. Degrades, never throws.
 */

import { NextResponse } from 'next/server';

import { agentCommsStatus } from '@/lib/agenticmail/actions';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET() {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  try {
    const status = await agentCommsStatus();
    return NextResponse.json(status);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: detail.slice(0, 300) }, { status: 502 });
  }
}
