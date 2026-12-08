/**
 * Opportunity engine — DealDesk agent (doc Gap 2 / §5.2 #4).
 * ==================================================================
 *
 * Opportunities were previously created only at handoff (stage "won") with
 * no progression, forecast or loss capture. This engine gives the whole
 * lifecycle real pipeline management:
 *
 *   - create opportunities mid-funnel (discovery … negotiation)
 *   - stage progression with probability discipline and audit events
 *   - won/lost capture with competitor + loss reason (metrics feed)
 *   - forecast: per-stage value, weighted pipeline, overdue next steps
 *
 * Agents propose; the engine validates and records. LLM is never involved.
 */

import { db } from '@/lib/db';
import { recordEvent } from './events';
import { OPPORTUNITY_STAGES, type OpportunityStage } from './types';

export interface OpportunityInput {
  accountId: string;
  name: string;
  problem?: string | null;
  stage?: string;
  amount?: number | null;
  probability?: number | null;
  competitor?: string | null;
  nextStep?: string | null;
  nextStepDueAt?: Date | null;
  leadId?: string | null;
}

export interface UpdateOpportunityInput {
  opportunityId: string;
  stage?: string;
  amount?: number | null;
  probability?: number | null;
  competitor?: string | null;
  lossReason?: string | null;
  nextStep?: string | null;
  nextStepDueAt?: Date | null;
  name?: string | null;
}

export interface OpportunityMutationResult {
  ok: boolean;
  reason?: string;
  opportunity?: {
    id: string; accountId: string; name: string; stage: string;
    amount: number; probability: number; competitor: string | null;
    lossReason: string | null; nextStep: string | null;
  };
}

function clampProbability(stage: string, provided: number | null | undefined, current: number): number {
  if (stage === 'won') return 100;
  if (stage === 'lost') return 0;
  if (provided != null && Number.isFinite(provided)) return Math.max(0, Math.min(100, Math.round(provided)));
  return current;
}

/** Create an opportunity (any stage). Validates stage + account. */
export async function createOpportunity(
  input: OpportunityInput,
  actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null } = { actorType: 'agent', actorId: 'dealdesk' },
): Promise<OpportunityMutationResult> {
  if (!input.accountId || !input.name?.trim()) {
    return { ok: false, reason: 'accountId and name are required' };
  }
  const account = await db.account.findUnique({ where: { id: input.accountId } });
  if (!account) return { ok: false, reason: 'Account not found' };

  const stage = (input.stage && OPPORTUNITY_STAGES.includes(input.stage as OpportunityStage) ? input.stage : 'discovery') as OpportunityStage;
  const amount = input.amount != null && Number.isFinite(input.amount) ? Math.max(0, input.amount) : 0;
  const probability = clampProbability(stage, input.probability, stage === 'discovery' ? 20 : 40);

  const opp = await db.opportunity.create({
    data: {
      accountId: input.accountId,
      leadId: input.leadId ?? null,
      name: input.name.trim(),
      problem: input.problem?.trim() || null,
      stage,
      amount,
      probability,
      competitor: input.competitor?.trim() || null,
      nextStep: input.nextStep?.trim() || null,
      nextStepDueAt: input.nextStepDueAt ?? null,
      closedAt: stage === 'won' || stage === 'lost' ? new Date() : null,
    },
  });

  await recordEvent({
    eventType: stage === 'won' ? 'opportunity_won' : 'opportunity_created',
    accountId: input.accountId,
    entityType: 'opportunity',
    entityId: opp.id,
    actorType: actor.actorType,
    actorId: actor.actorId ?? 'dealdesk',
    summary: `Opportunity "${opp.name}" created at stage ${stage} ($${amount.toLocaleString()}, ${probability}%) for ${account.name}`,
    payload: { stage, amount, probability },
  });
  return { ok: true, opportunity: pick(opp) };
}

/** Update an opportunity: stage progression, amounts, competitor, loss reason. */
export async function updateOpportunity(
  input: UpdateOpportunityInput,
  actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null } = { actorType: 'agent', actorId: 'dealdesk' },
): Promise<OpportunityMutationResult> {
  const existing = await db.opportunity.findUnique({ where: { id: input.opportunityId }, include: { account: { select: { name: true } } } });
  if (!existing) return { ok: false, reason: 'Opportunity not found' };

  const stage = input.stage && OPPORTUNITY_STAGES.includes(input.stage as OpportunityStage)
    ? (input.stage as OpportunityStage)
    : (existing.stage as OpportunityStage);

  // Loss discipline (doc: loss reasons are required evidence for honest win-back)
  if (stage === 'lost' && !input.lossReason && !existing.lossReason) {
    return { ok: false, reason: 'A lossReason is required when marking an opportunity lost (honest loss capture)' };
  }

  const amount = input.amount != null && Number.isFinite(input.amount) ? Math.max(0, input.amount) : existing.amount;
  const probability = clampProbability(stage, input.probability, existing.probability);

  const updated = await db.opportunity.update({
    where: { id: input.opportunityId },
    data: {
      ...(input.name?.trim() ? { name: input.name.trim() } : {}),
      stage,
      amount,
      probability,
      ...(input.competitor !== undefined ? { competitor: input.competitor?.trim() || null } : {}),
      ...(input.lossReason !== undefined ? { lossReason: input.lossReason?.trim() || null } : {}),
      ...(input.nextStep !== undefined ? { nextStep: input.nextStep?.trim() || null } : {}),
      ...(input.nextStepDueAt !== undefined ? { nextStepDueAt: input.nextStepDueAt } : {}),
      ...((stage === 'won' || stage === 'lost') && !existing.closedAt ? { closedAt: new Date() } : {}),
    },
  });

  const stageChanged = stage !== existing.stage;
  const materialChange = stageChanged || amount !== existing.amount || probability !== existing.probability;
  if (materialChange) {
    const eventType =
      stage === 'won' ? 'opportunity_won' :
      stage === 'lost' ? 'opportunity_lost' :
      stageChanged ? 'opportunity_advanced' : 'opportunity_updated';
    await recordEvent({
      eventType,
      accountId: existing.accountId,
      entityType: 'opportunity',
      entityId: updated.id,
      actorType: actor.actorType,
      actorId: actor.actorId ?? 'dealdesk',
      summary: stageChanged
        ? `Opportunity "${updated.name}" ${existing.stage} → ${stage} (${updated.probability}%, $${updated.amount.toLocaleString()})`
        : `Opportunity "${updated.name}" updated: $${updated.amount.toLocaleString()}, ${updated.probability}%`,
      payload: { from: existing.stage, to: stage, fromAmount: existing.amount, toAmount: updated.amount },
    });
  }

  return {
    ok: true,
    opportunity: pick(updated),
    reason: stageChanged ? `Stage ${existing.stage} → ${stage}` : 'Updated',
  };
}

/** Forecast + pipeline view: per-stage aggregates, weighted value, overdue next steps. */
export async function getOpportunityForecast() {
  const [opportunities, now] = await Promise.all([
    db.opportunity.findMany({
      include: { account: { select: { id: true, name: true, state: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    }),
    Promise.resolve(new Date()),
  ]);

  const open = opportunities.filter((o) => o.stage !== 'won' && o.stage !== 'lost');
  const byStage: Array<{ stage: string; count: number; value: number; weighted: number }> = [];
  for (const stage of OPPORTUNITY_STAGES) {
    const rows = opportunities.filter((o) => o.stage === stage);
    if (rows.length === 0) continue;
    byStage.push({
      stage,
      count: rows.length,
      value: rows.reduce((a, o) => a + o.amount, 0),
      weighted: rows.reduce((a, o) => a + (o.amount * o.probability) / 100, 0),
    });
  }

  const won = opportunities.filter((o) => o.stage === 'won');
  const lost = opportunities.filter((o) => o.stage === 'lost');
  const overdueNextSteps = open.filter((o) => o.nextStepDueAt && o.nextStepDueAt.getTime() < now.getTime());

  const lossReasons = new Map<string, number>();
  for (const o of lost) {
    const reason = o.lossReason?.trim() || 'unrecorded';
    lossReasons.set(reason, (lossReasons.get(reason) ?? 0) + 1);
  }

  return {
    opportunities: opportunities.map((o) => ({
      id: o.id,
      accountId: o.accountId,
      accountName: o.account.name,
      accountState: o.account.state,
      name: o.name,
      stage: o.stage,
      amount: o.amount,
      probability: o.probability,
      competitor: o.competitor,
      lossReason: o.lossReason,
      nextStep: o.nextStep,
      nextStepDueAt: o.nextStepDueAt?.toISOString() ?? null,
      mutualActionPlan: o.mutualActionPlan ? safeJson(o.mutualActionPlan) : null,
      closedAt: o.closedAt?.toISOString() ?? null,
      updatedAt: o.updatedAt.toISOString(),
    })),
    forecast: {
      openCount: open.length,
      openValue: open.reduce((a, o) => a + o.amount, 0),
      weightedValue: Math.round(open.reduce((a, o) => a + (o.amount * o.probability) / 100, 0)),
      byStage,
      wonCount: won.length,
      wonValue: won.reduce((a, o) => a + o.amount, 0),
      lostCount: lost.length,
      winRate: won.length + lost.length > 0 ? Math.round((won.length / (won.length + lost.length)) * 1000) / 10 : null,
      overdueNextSteps: overdueNextSteps.map((o) => ({
        id: o.id, name: o.name, account: o.account.name,
        nextStep: o.nextStep, dueAt: o.nextStepDueAt!.toISOString(),
      })),
      lossReasons: [...lossReasons.entries()].map(([reason, count]) => ({ reason, count })),
    },
  };
}

function pick(o: {
  id: string; accountId: string; name: string; stage: string;
  amount: number; probability: number; competitor: string | null;
  lossReason: string | null; nextStep: string | null;
}) {
  return {
    id: o.id, accountId: o.accountId, name: o.name, stage: o.stage,
    amount: o.amount, probability: o.probability, competitor: o.competitor,
    lossReason: o.lossReason, nextStep: o.nextStep,
  };
}

function safeJson(text: string): unknown {
  try { return JSON.parse(text); } catch { return text; }
}
