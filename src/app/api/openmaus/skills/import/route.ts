/**
 * /api/openmaus/skills/import — import one SKILL.md into the platform
 *
 * POST { markdown: string, agent?: AgentName }
 * Validates with the OpenMausBot rules (name, description, size), statically
 * scans for the three registry red flags, and installs the skill for the
 * agents it fits (or the requested agent). Warnings surface in the result —
 * the reviewer decides, never a silent rejection.
 */
import { NextRequest, NextResponse } from 'next/server';

import { importSkillFromText } from '@/lib/openmaus/skill-sync';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const markdown = typeof body?.markdown === 'string' ? body.markdown : null;
    if (!markdown || !markdown.trim()) {
      return NextResponse.json({ error: 'Request body must include a non-empty "markdown" (SKILL.md text)' }, { status: 400 });
    }
    const agent = typeof body?.agent === 'string' ? body.agent : undefined;
    const result = await importSkillFromText(markdown, agent as never);
    return NextResponse.json(result, { status: result.installed ? 200 : 422 });
  } catch (error) {
    console.error('[openmaus:skills/import] POST error:', error);
    return NextResponse.json({ error: 'Skill import failed' }, { status: 500 });
  }
}
