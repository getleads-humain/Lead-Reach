import { NextRequest, NextResponse } from 'next/server';
import { getOpportunityForecast, createOpportunity, updateOpportunity } from '@/lib/lifecycle/opportunities';

/**
 * GET   /api/lifecycle/opportunities — the pipeline + forecast (doc Gap 2):
 *         every opportunity with account context, per-stage aggregates,
 *         weighted pipeline value, win rate, overdue next steps, loss reasons.
 * POST  /api/lifecycle/opportunities — create: { accountId, name, stage?, amount?, probability?, competitor?, nextStep?, nextStepDueAt? }
 * PATCH /api/lifecycle/opportunities — update: { opportunityId, stage?, amount?, probability?, competitor?, lossReason?, nextStep?, nextStepDueAt? }
 *
 * Opportunities previously existed only as a "won" marker created at handoff.
 * Now the full discovery → qualification → proposal → negotiation → won/lost
 * progression is real, with loss-reason discipline (no silent losses).
 */
export async function GET() {
  try {
    const data = await getOpportunityForecast();
    return NextResponse.json(data);
  } catch (error) {
    console.error('[lifecycle/opportunities GET] failed:', error);
    return NextResponse.json({ error: 'Failed to load pipeline' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const result = await createOpportunity(
      {
        accountId: String(body.accountId ?? ''),
        name: String(body.name ?? ''),
        problem: body.problem ? String(body.problem) : null,
        stage: body.stage ? String(body.stage) : undefined,
        amount: num(body.amount),
        probability: num(body.probability),
        competitor: body.competitor ? String(body.competitor) : null,
        nextStep: body.nextStep ? String(body.nextStep) : null,
        nextStepDueAt: body.nextStepDueAt ? new Date(String(body.nextStepDueAt)) : null,
      },
      { actorType: 'user', actorId: null },
    );
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ ok: true, opportunity: result.opportunity }, { status: 201 });
  } catch (error) {
    console.error('[lifecycle/opportunities POST] failed:', error);
    return NextResponse.json({ error: 'Failed to create opportunity' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const result = await updateOpportunity(
      {
        opportunityId: String(body.opportunityId ?? ''),
        ...(body.stage != null ? { stage: String(body.stage) } : {}),
        ...(body.amount !== undefined ? { amount: num(body.amount) } : {}),
        ...(body.probability !== undefined ? { probability: num(body.probability) } : {}),
        ...(body.competitor !== undefined ? { competitor: body.competitor ? String(body.competitor) : null } : {}),
        ...(body.lossReason !== undefined ? { lossReason: body.lossReason ? String(body.lossReason) : null } : {}),
        ...(body.nextStep !== undefined ? { nextStep: body.nextStep ? String(body.nextStep) : null } : {}),
        ...(body.nextStepDueAt !== undefined ? { nextStepDueAt: body.nextStepDueAt ? new Date(String(body.nextStepDueAt)) : null } : {}),
      },
      { actorType: 'user', actorId: null },
    );
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ ok: true, opportunity: result.opportunity, reason: result.reason });
  } catch (error) {
    console.error('[lifecycle/opportunities PATCH] failed:', error);
    return NextResponse.json({ error: 'Failed to update opportunity' }, { status: 500 });
  }
}

function num(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
