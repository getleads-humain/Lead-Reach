/**
 * GET /api/agenticmail/voice/mission?id=<dbId> — one call mission with its
 * transcript (refreshed from the server when non-terminal).
 */

import { NextResponse } from 'next/server';

import { db } from '@/lib/db';
import { refreshCallMissions } from '@/lib/agenticmail/actions';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const id = (url.searchParams.get('id') || '').trim();
  if (!id) {
    return NextResponse.json({ error: 'Mission id is required.' }, { status: 400 });
  }

  const mission = await db.agentCallMission.findUnique({ where: { id } });
  if (!mission) {
    return NextResponse.json({ error: 'Mission not found.' }, { status: 404 });
  }

  if (!['completed', 'failed', 'cancelled'].includes(mission.status)) {
    await refreshCallMissions(mission.agentSlug);
  }
  const fresh = (await db.agentCallMission.findUnique({ where: { id } })) ?? mission;
  return NextResponse.json({ mission: fresh });
}
