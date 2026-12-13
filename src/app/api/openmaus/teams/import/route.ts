/**
 * /api/openmaus/teams/import — install a portable team playbook
 *
 * POST { markdown?: string, url?: string, dryRun?: boolean }
 *   markdown — the BotMRR Markdown / openmaus.package JSON text
 *   url      — a public URL to fetch it from (SSRF-guarded), e.g. a raw
 *              GitHub URL from https://github.com/milind-soni/openmausbot-teams
 *   dryRun   — validate + review only, install nothing (the review screen
 *              before "Add to OpenMausBot")
 *
 * Install: agents → WorkforceAgents, skills → AgentSkill, routines →
 * AgentCronJob (always paused), connections stay off until approved.
 */
import { NextRequest, NextResponse } from 'next/server';

import { safeFetch } from '@/lib/url-guard';
import { installTeamPackage, reviewTeamPackage } from '@/lib/openmaus/team-install';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const dryRun = body?.dryRun === true;

    let source: string | Record<string, unknown> | null = null;
    if (typeof body?.markdown === 'string' && body.markdown.trim()) {
      source = body.markdown;
    } else if (typeof body?.url === 'string' && body.url.trim()) {
      try {
        const response = await safeFetch(body.url, { headers: { 'user-agent': 'Lead-Reach-OpenMausBot-Import/1.0' } });
        if (!response.ok) {
          return NextResponse.json({ error: `Fetch failed with status ${response.status}` }, { status: 422 });
        }
        const text = await response.text();
        try {
          source = JSON.parse(text) as Record<string, unknown>;
        } catch {
          source = text;
        }
      } catch (err) {
        return NextResponse.json({
          error: `URL fetch rejected: ${err instanceof Error ? err.message : 'unsafe URL'}`,
        }, { status: 422 });
      }
    } else {
      return NextResponse.json({ error: 'Request body must include "markdown" (package text) or "url" (public package URL)' }, { status: 400 });
    }

    if (dryRun) {
      try {
        const review = reviewTeamPackage(source as never);
        return NextResponse.json({ ok: true, dryRun: true, review });
      } catch (err) {
        return NextResponse.json({
          ok: false,
          dryRun: true,
          error: err instanceof Error ? err.message : 'not a valid package',
        }, { status: 422 });
      }
    }

    const summary = await installTeamPackage(source as never);
    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    const message = error instanceof Error && error.name === 'PackageFormatError'
      ? error.message
      : 'Team import failed';
    console.error('[openmaus:teams/import] POST error:', error);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
