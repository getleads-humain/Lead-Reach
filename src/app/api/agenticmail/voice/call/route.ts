/**
 * POST /api/agenticmail/voice/call — start an agent-driven outbound voice
 * call mission (optionally folding a call-skill playbook into the brief).
 */

import { NextResponse } from 'next/server';

import { startAgentCall } from '@/lib/agenticmail/actions';
import { commsForAgent } from '@/lib/agenticmail/agents';
import { getCallSkill } from '@/lib/agenticmail/skills';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  let body: { agentSlug?: string; to?: string; task?: string; skillId?: string };
  try {
    body = (await request.json()) as { agentSlug?: string; to?: string; task?: string; skillId?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const agentSlug = (body.agentSlug ?? '').trim();
  const to = (body.to ?? '').trim();
  const task = (body.task ?? '').trim();
  const skillId = (body.skillId ?? '').trim();
  if (!commsForAgent(agentSlug)) {
    return NextResponse.json({ error: 'Choose a valid calling agent.' }, { status: 400 });
  }
  if (skillId && !(await getCallSkill(skillId))) {
    return NextResponse.json({ error: `Unknown call skill '${skillId}'.` }, { status: 400 });
  }

  const outcome = await startAgentCall(agentSlug, to, task, skillId || undefined);
  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, mission: outcome.mission });
}
