import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { recordEvent } from '@/lib/lifecycle/events';
import { computeHealthSnapshot } from '@/lib/lifecycle/health';
import { applyAccountTransition } from '@/lib/lifecycle/state-machine';

/**
 * POST /api/lifecycle/records — direct record operations used by the
 * Account 360 workspace (the human's hands in the loop):
 *
 *   { type: 'milestone_status', milestoneId, status, blockedReason? }
 *   { type: 'outcome_upsert',   accountId, goal, baseline?, target?, current?, unit?, method?, status?, targetDate? }
 *   { type: 'person_upsert',    accountId, fullName, jobTitle?, email?, committeeRole?, seniority? }
 *   { type: 'support_update',   caseId, status?, firstResponse?, severity?, rootCause? }
 *
 * Every operation emits the matching lifecycle event; score-relevant
 * changes recompute health immediately.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const type = String(body.type ?? '');

    switch (type) {
      case 'milestone_status': {
        const milestoneId = String(body.milestoneId ?? '');
        const status = String(body.status ?? '');
        const allowed = ['pending', 'in_progress', 'completed', 'blocked', 'skipped'];
        if (!milestoneId || !allowed.includes(status)) {
          return NextResponse.json({ error: `milestoneId and status (${allowed.join('|')}) are required` }, { status: 400 });
        }
        const milestone = await db.onboardingMilestone.findUnique({ where: { id: milestoneId }, include: { plan: true } });
        if (!milestone) return NextResponse.json({ error: 'Milestone not found' }, { status: 404 });

        await db.onboardingMilestone.update({
          where: { id: milestoneId },
          data: {
            status,
            completedAt: status === 'completed' ? new Date() : null,
            blockedReason: status === 'blocked' ? String(body.blockedReason ?? 'Blocked') : null,
          },
        });

        await recordEvent({
          eventType: status === 'completed' ? 'onboarding_milestone_completed' : 'onboarding_stalled',
          accountId: milestone.plan.accountId,
          entityType: 'onboarding',
          entityId: milestoneId,
          actorType: 'user',
          actorId: null,
          summary: `Milestone "${milestone.title}" → ${status}`,
        });

        // All milestones complete → plan completed; advance account to activating
        const siblings = await db.onboardingMilestone.findMany({ where: { planId: milestone.planId } });
        const allDone = siblings.every((m) => m.status === 'completed' || m.status === 'skipped');
        let transitioned: string | null = null;
        if (allDone && milestone.plan.status !== 'completed') {
          await db.onboardingPlan.update({ where: { id: milestone.planId }, data: { status: 'completed' } });
          const account = await db.account.findUnique({ where: { id: milestone.plan.accountId } });
          if (account && account.state === 'onboarding') {
            const t = await applyAccountTransition(account.id, 'activating', { actorType: 'system', actorId: 'lifecycle' }, 'Onboarding milestones complete');
            transitioned = t.ok ? 'account → activating' : t.reason;
          }
        }
        await computeHealthSnapshot(milestone.plan.accountId, { actorType: 'system', actorId: 'lifecycle' });
        return NextResponse.json({ ok: true, allDone, transitioned });
      }

      case 'outcome_upsert': {
        const accountId = String(body.accountId ?? '');
        const goal = String(body.goal ?? '').trim();
        if (!accountId || !goal) return NextResponse.json({ error: 'accountId and goal are required' }, { status: 400 });
        const outcomeId = body.outcomeId ? String(body.outcomeId) : null;

        const data = {
          goal,
          baseline: num(body.baseline),
          target: num(body.target),
          current: num(body.current),
          unit: body.unit ? String(body.unit) : null,
          method: body.method ? String(body.method) : null,
          status: body.status ? String(body.status) : 'not_started',
          evidence: body.evidence ? String(body.evidence) : null,
          targetDate: body.targetDate ? new Date(String(body.targetDate)) : null,
        };

        const outcome = outcomeId
          ? await db.outcome.update({ where: { id: outcomeId }, data })
          : await db.outcome.create({ data: { ...data, accountId } });

        const previous = outcomeId ? await db.outcome.findUnique({ where: { id: outcomeId } }) : null;
        void previous;

        await recordEvent({
          eventType: outcomeId ? 'outcome_updated' : 'outcome_defined',
          accountId,
          entityType: 'outcome',
          entityId: outcome.id,
          actorType: 'user',
          actorId: null,
          summary: `${outcomeId ? 'Outcome updated' : 'Outcome defined'}: ${goal} [${data.status}]`,
          payload: { baseline: data.baseline, target: data.target, current: data.current, unit: data.unit },
        });

        // Achieved outcome on an adopting account can advance to value_delivered
        if (data.status === 'achieved') {
          await recordEvent({
            eventType: 'outcome_achieved', accountId, entityType: 'outcome', entityId: outcome.id,
            actorType: 'user', actorId: null,
            summary: `Outcome achieved: ${goal}`,
          });
          const account = await db.account.findUnique({ where: { id: accountId } });
          const outcomes = await db.outcome.findMany({ where: { accountId } });
          if (account && account.state === 'adopting' && outcomes.length > 0 && outcomes.every((o) => o.status === 'achieved')) {
            await applyAccountTransition(accountId, 'value_delivered', { actorType: 'system', actorId: 'lifecycle' }, 'All declared outcomes achieved');
          }
        }
        await computeHealthSnapshot(accountId, { actorType: 'system', actorId: 'lifecycle' });
        return NextResponse.json({ ok: true, outcome });
      }

      case 'person_upsert': {
        const accountId = String(body.accountId ?? '');
        const fullName = String(body.fullName ?? '').trim();
        if (!accountId || !fullName) return NextResponse.json({ error: 'accountId and fullName are required' }, { status: 400 });
        const personId = body.personId ? String(body.personId) : null;
        const data = {
          fullName,
          jobTitle: body.jobTitle ? String(body.jobTitle) : null,
          email: body.email ? String(body.email).toLowerCase().trim() : null,
          committeeRole: body.committeeRole ? String(body.committeeRole) : null,
          seniority: body.seniority ? String(body.seniority) : null,
        };
        const person = personId
          ? await db.person.update({ where: { id: personId }, data })
          : await db.person.create({ data: { ...data, accountId } });
        await recordEvent({
          eventType: 'identity_merged',
          accountId,
          entityType: 'person',
          entityId: person.id,
          actorType: 'user',
          actorId: null,
          summary: `${personId ? 'Updated' : 'Added'} committee member ${fullName}${data.committeeRole ? ` (${data.committeeRole})` : ''}`,
        });
        await computeHealthSnapshot(accountId, { actorType: 'system', actorId: 'lifecycle' });
        return NextResponse.json({ ok: true, person });
      }

      case 'support_update': {
        const caseId = String(body.caseId ?? '');
        if (!caseId) return NextResponse.json({ error: 'caseId is required' }, { status: 400 });
        const existing = await db.supportCase.findUnique({ where: { id: caseId } });
        if (!existing) return NextResponse.json({ error: 'Case not found' }, { status: 404 });
        const status = body.status ? String(body.status) : undefined;
        const allowed = ['open', 'in_progress', 'waiting_customer', 'resolved', 'escalated', 'closed'];
        if (status && !allowed.includes(status)) {
          return NextResponse.json({ error: `status must be one of ${allowed.join('|')}` }, { status: 400 });
        }
        const updated = await db.supportCase.update({
          where: { id: caseId },
          data: {
            ...(status ? { status } : {}),
            ...(status === 'in_progress' && !existing.firstResponseAt ? { firstResponseAt: new Date() } : {}),
            ...(status === 'resolved' || status === 'closed' ? { resolvedAt: new Date() } : {}),
            ...(body.rootCause ? { rootCause: String(body.rootCause) } : {}),
            ...(body.severity ? { severity: String(body.severity) } : {}),
          },
        });
        await recordEvent({
          eventType: status === 'escalated' ? 'support_case_escalated' : status === 'resolved' || status === 'closed' ? 'support_case_resolved' : 'support_case_opened',
          accountId: existing.accountId,
          entityType: 'support_case',
          entityId: caseId,
          actorType: 'user',
          actorId: null,
          summary: `Case "${existing.subject}" → ${status ?? 'updated'}`,
        });
        await computeHealthSnapshot(existing.accountId, { actorType: 'system', actorId: 'lifecycle' });
        return NextResponse.json({ ok: true, case: updated });
      }

      default:
        return NextResponse.json({ error: `Unknown record type "${type}"` }, { status: 400 });
    }
  } catch (error) {
    console.error('[lifecycle/records POST] failed:', error);
    return NextResponse.json({ error: 'Record operation failed' }, { status: 500 });
  }
}

function num(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
