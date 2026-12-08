import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { recordEvent } from '@/lib/lifecycle/events';
import { applyAccountTransition } from '@/lib/lifecycle/state-machine';

/**
 * GET  /api/lifecycle/approvals — the approval inbox (autonomy matrix, doc Gap 5).
 * POST /api/lifecycle/approvals — decide an approval:
 *        { id, decision: 'approve' | 'reject', reason?, decidedBy? }
 *
 * Approving executes the gated action where the system can do so safely
 * (state transitions); rejection records the human override (guardrail metric).
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') ?? 'pending';
    const approvals = await db.approvalRequest.findMany({
      where: status === 'all' ? {} : { status },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const counts = await db.approvalRequest.groupBy({ by: ['status'], _count: true });
    return NextResponse.json({
      approvals: approvals.map((a) => ({ ...a, payload: safeParse(a.payload) })),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    });
  } catch (error) {
    console.error('[lifecycle/approvals GET] failed:', error);
    return NextResponse.json({ error: 'Failed to list approvals' }, { status: 500 });
  }
}

function safeParse(json: string | null): unknown {
  if (!json) return null;
  try { return JSON.parse(json); } catch { return json; }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { id?: string; decision?: string; reason?: string; decidedBy?: string };
    const { id, decision } = body;
    if (!id || (decision !== 'approve' && decision !== 'reject')) {
      return NextResponse.json({ error: 'id and decision ("approve"|"reject") are required' }, { status: 400 });
    }
    const approval = await db.approvalRequest.findUnique({ where: { id } });
    if (!approval) return NextResponse.json({ error: 'Approval not found' }, { status: 404 });
    if (approval.status !== 'pending') {
      return NextResponse.json({ error: `Approval already ${approval.status}` }, { status: 409 });
    }

    const updated = await db.approvalRequest.update({
      where: { id },
      data: {
        status: decision === 'approve' ? 'approved' : 'rejected',
        decidedBy: body.decidedBy ?? 'user',
        decidedAt: new Date(),
        decisionReason: body.reason ?? null,
      },
    });

    await recordEvent({
      eventType: 'approval_decided',
      accountId: approval.entityType === 'account' ? approval.entityId : null,
      entityType: 'approval',
      entityId: id,
      actorType: 'user',
      actorId: body.decidedBy ?? null,
      summary: `Approval ${decision}d: ${approval.actionType}${body.reason ? ` — ${body.reason}` : ''}`,
      payload: { actionType: approval.actionType, decision, reason: body.reason ?? null },
    });

    // Execute the gated transition when it is a state change we can apply.
    // viaApproval=true: the human already decided — apply without re-queueing.
    // Covers stage_transition (churn/expansion) and data_deletion (opt-out).
    let executed: string | null = null;
    const isTransitionApproval =
      approval.entityType === 'account' &&
      approval.entityId &&
      ['stage_transition', 'data_deletion', 'expansion_offer'].includes(approval.actionType) &&
      typeof safeParse(approval.payload) === 'object' &&
      safeParse(approval.payload) !== null &&
      'transition' in (safeParse(approval.payload) as Record<string, unknown>);
    if (decision === 'approve' && isTransitionApproval) {
      const payload = safeParse(approval.payload) as { transition?: string } | null;
      const to = payload?.transition?.split('->')[1];
      if (to) {
        const result = await applyAccountTransition(
          approval.entityId!,
          to,
          { actorType: 'user', actorId: body.decidedBy ?? 'user' },
          'Approved via approval inbox',
          { viaApproval: true },
        );
        executed = result.ok ? `Transition applied: ${result.state}` : result.reason;
      }
    }
    if (decision === 'approve' && approval.actionType === 'advocacy_publish' && approval.entityId) {
      await recordEvent({
        eventType: 'advocacy_approved',
        accountId: approval.entityId,
        entityType: 'approval',
        entityId: id,
        actorType: 'user',
        actorId: body.decidedBy ?? 'user',
        summary: 'Advocacy approved — customer permission captured',
      });
      executed = 'Advocacy approval recorded';
    }

    return NextResponse.json({ ok: true, approval: updated, executed });
  } catch (error) {
    console.error('[lifecycle/approvals POST] failed:', error);
    return NextResponse.json({ error: 'Failed to decide approval' }, { status: 500 });
  }
}
