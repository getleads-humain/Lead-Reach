/**
 * POST /api/email-ops/agent-cycle — trigger the agentic mail operations
 * engine. Body: { mode: 'next' | 'all', slug?: string, budgetMs?: number }.
 *
 * 'next' runs one agent's routine (round-robin); 'all' runs a budgeted
 * batch that resumes on the next cycle; { slug } runs that specific agent.
 * Sends are real, from each agent's OWN Atomic Mail account, de-duplicated
 * per subject/day.
 */

import { NextResponse } from 'next/server';

import { runAgentMailCycle, runAgentMailRoutine } from '@/lib/email-ops/agent-ops';
import { mailboxForAgent } from '@/lib/atomicmail/agents';
import { requireEmailOpsSession } from '@/lib/email-ops/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(request: Request) {
  const guard = await requireEmailOpsSession();
  if (!guard.ok) return guard.response;

  let body: { mode?: string; slug?: string; budgetMs?: number } = {};
  try {
    body = (await request.json()) as { mode?: string; slug?: string; budgetMs?: number };
  } catch {
    body = {};
  }

  try {
    if (body.slug) {
      if (!mailboxForAgent(body.slug)) {
        return NextResponse.json({ error: 'Unknown agent slug.' }, { status: 400 });
      }
      const result = await runAgentMailRoutine(body.slug);
      return NextResponse.json({
        ok: result.outcome !== 'failed',
        outcome: result.outcome,
        subject: result.subject ?? null,
        error: result.error ?? null,
        durationMs: result.durationMs,
      });
    }

    const mode = body.mode === 'all' ? 'all' : 'next';
    const budgetMs = Math.min(Math.max(body.budgetMs ?? 150_000, 20_000), 240_000);
    const result = await runAgentMailCycle(mode, { budgetMs });
    return NextResponse.json({
      ok: result.failed === 0,
      sent: result.sent,
      skipped: result.skipped,
      failed: result.failed,
      ran: result.ran.length,
      budgetExhausted: result.budgetExhausted,
      durationMs: result.durationMs,
      details: result.results.map((r) => ({
        slug: r.slug,
        outcome: r.outcome,
        subject: r.subject ?? null,
        error: r.error ?? null,
      })),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: detail.slice(0, 300) }, { status: 500 });
  }
}
