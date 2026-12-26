/**
 * GET /api/agenticmail/skills — browse the vendored AgenticMail call-skill
 * library. Without ?id: all summaries (recommended first). With ?id: the
 * full playbook.
 */

import { NextResponse } from 'next/server';

import { getCallSkill, listCallSkills } from '@/lib/agenticmail/skills';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const id = (url.searchParams.get('id') || '').trim();
  if (id) {
    const skill = await getCallSkill(id);
    if (!skill) {
      return NextResponse.json({ error: `Unknown call skill '${id}'.` }, { status: 404 });
    }
    return NextResponse.json({ skill });
  }

  const skills = await listCallSkills();
  const ordered = [...skills.filter((skill) => skill.recommended), ...skills.filter((skill) => !skill.recommended)];
  return NextResponse.json({ skills: ordered, count: ordered.length });
}
