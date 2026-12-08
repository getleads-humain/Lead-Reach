/**
 * Customer health engine — Pulse agent (doc §8).
 * ==================================================================
 *
 * A TRANSPARENT component model, never a black box:
 *   Outcome progress        25%  — progress against declared customer goals
 *   Adoption depth          20%  — critical-workflow completion, user breadth
 *   Stakeholder coverage    15%  — champion strength, committee continuity
 *   Support friction        15%  — (inverse) severity, recurrence, SLA breaches
 *   Relationship sentiment  10%  — CSAT/NPS + reply sentiment where valid
 *   Commercial stability    10%  — contract status, renewal proximity
 *   External risk            5%  — (inverse) funding/leadership/competitor moves
 *
 * Every component score ships with human-readable evidence. States:
 * healthy / monitor / at_risk / critical / recovering / renewing / expanded /
 * churned / opted_out. Snapshots are append-only history.
 */

import { db } from '@/lib/db';
import { recordEvent } from './events';
import type { HealthState } from './types';

export interface HealthComponentScore {
  score: number;
  evidence: string;
}

export interface HealthBreakdown {
  overall: number;
  state: HealthState;
  components: {
    outcomeProgress: HealthComponentScore;
    adoptionDepth: HealthComponentScore;
    stakeholderCoverage: HealthComponentScore;
    supportFriction: HealthComponentScore;
    relationshipSentiment: HealthComponentScore;
    commercialStability: HealthComponentScore;
    externalRisk: HealthComponentScore;
  };
  recommendedAction: string;
  recommendedPlaybook: string | null;
}

const DAY = 24 * 60 * 60 * 1000;

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Outcome progress (25%): average normalized progress toward each declared goal. */
async function scoreOutcomes(accountId: string): Promise<HealthComponentScore> {
  const outcomes = await db.outcome.findMany({ where: { accountId } });
  if (outcomes.length === 0) {
    return { score: 0, evidence: 'No customer outcomes defined yet — Activate agent should define the first-value outcome.' };
  }
  const parts: string[] = [];
  let total = 0;
  for (const o of outcomes) {
    let s: number;
    if (o.status === 'achieved') s = 100;
    else if (o.status === 'missed') s = 10;
    else if (o.status === 'at_risk') s = 30;
    else if (o.baseline != null && o.target != null && o.current != null && o.target !== o.baseline) {
      s = ((o.current - o.baseline) / (o.target - o.baseline)) * 100;
    } else {
      s = o.status === 'on_track' ? 50 : 5;
    }
    total += clamp(s);
    parts.push(`${o.goal}: ${Math.round(clamp(s))}% (${o.status})`);
  }
  return { score: clamp(total / outcomes.length), evidence: parts.join('; ') };
}

/** Adoption depth (20%): critical workflow completions + feature breadth (30d window). */
async function scoreAdoption(accountId: string): Promise<HealthComponentScore> {
  const since = new Date(Date.now() - 30 * DAY);
  const events = await db.productEvent.findMany({
    where: { accountId, occurredAt: { gte: since } },
    select: { eventType: true, feature: true },
  });
  if (events.length === 0) {
    return { score: 0, evidence: 'No product usage recorded in the last 30 days — log events via Activate or a product-analytics connector.' };
  }
  const workflows = events.filter((e) => e.eventType === 'workflow_completed').length;
  const features = new Set(events.map((e) => e.feature || e.eventType)).size;
  const logins = events.filter((e) => e.eventType === 'login').length;
  // Depth = completions (0→100 over 12), breadth = distinct features (0→100 over 5)
  const depth = Math.min(100, (workflows / 12) * 100);
  const breadth = Math.min(100, (features / 5) * 100);
  const score = clamp(depth * 0.6 + breadth * 0.4);
  return {
    score,
    evidence: `${workflows} critical-workflow completions, ${features} distinct features, ${logins} logins in 30d`,
  };
}

/** Stakeholder coverage (15%): champion + committee roles covered. */
async function scoreStakeholders(accountId: string): Promise<HealthComponentScore> {
  const people = await db.person.findMany({ where: { accountId } });
  if (people.length === 0) {
    return { score: 0, evidence: 'No buying-committee members recorded — Liaison/Gatekeeper should map the committee.' };
  }
  const roles = new Set(people.map((p) => p.committeeRole).filter(Boolean));
  let score = 20; // at least someone is known
  if (roles.has('champion')) score += 35;
  if (roles.has('decision_maker') || roles.has('economic_buyer')) score += 25;
  if (roles.size >= 3) score += 20;
  return {
    score: clamp(score),
    evidence: `${people.length} people mapped, roles: ${[...roles].join(', ') || 'none assigned'}${roles.has('champion') ? '' : ' — no champion identified'}`,
  };
}

/** Support friction (15%, inverted): open case load, severity, SLA breaches, recurrence. */
async function scoreSupport(accountId: string): Promise<HealthComponentScore> {
  const cases = await db.supportCase.findMany({ where: { accountId } });
  const open = cases.filter((c) => ['open', 'in_progress', 'waiting_customer', 'escalated'].includes(c.status));
  if (open.length === 0 && cases.length === 0) {
    return { score: 100, evidence: 'No support cases on record.' };
  }
  if (open.length === 0) {
    const avgCsat = cases.filter((c) => c.csat != null);
    const csatNote = avgCsat.length
      ? ` Resolved cases avg CSAT ${(avgCsat.reduce((a, c) => a + (c.csat ?? 0), 0) / avgCsat.length).toFixed(1)}/5.`
      : '';
    return { score: 95, evidence: `All ${cases.length} case(s) resolved.${csatNote}` };
  }
  let score = 90 - open.length * 10;
  const notes: string[] = [`${open.length} open case(s)`];
  if (open.some((c) => c.severity === 'urgent')) { score -= 30; notes.push('urgent severity present'); }
  else if (open.some((c) => c.severity === 'high')) { score -= 15; notes.push('high severity present'); }
  const now = Date.now();
  const breached = open.filter((c) => c.slaDueAt && c.slaDueAt.getTime() < now);
  if (breached.length) { score -= 20; notes.push(`${breached.length} SLA breach(es)`); }
  if (open.some((c) => c.status === 'escalated')) { score -= 15; notes.push('escalated case present'); }
  return { score: clamp(score), evidence: notes.join(', ') };
}

/** Relationship sentiment (10%): CSAT/NPS + classified reply sentiment.
 *  Reply sentiment comes from the deterministic Liaison classifier stored on
 *  outreach rows (positive 90 / neutral 50 / negative 15) over the last 90d,
 *  blended with CSAT where available (doc Gap 9: sentiment was CSAT-only). */
async function scoreSentiment(accountId: string): Promise<HealthComponentScore> {
  const [cases, feedbackEvents, advocacy, replies] = await Promise.all([
    db.supportCase.findMany({ where: { accountId, csat: { not: null } }, select: { csat: true } }),
    db.lifecycleEvent.findMany({
      where: { accountId, eventType: 'feedback_collected' },
      select: { payload: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    db.lifecycleEvent.count({
      where: { accountId, eventType: { in: ['advocacy_approved', 'renewal_accepted'] } },
    }),
    db.outreach.findMany({
      where: {
        lead: { accountId },
        repliedAt: { gte: new Date(Date.now() - 90 * DAY) },
        replySentiment: { not: null },
      },
      select: { replySentiment: true },
    }),
  ]);
  const feedbackScores: number[] = [];
  for (const f of feedbackEvents) {
    try {
      const parsed = JSON.parse(f.payload ?? '{}') as { csat?: number };
      if (typeof parsed.csat === 'number') feedbackScores.push(parsed.csat);
    } catch { /* ignore malformed payloads */ }
  }

  if (cases.length === 0 && feedbackScores.length === 0 && advocacy === 0 && replies.length === 0) {
    return { score: 50, evidence: 'No sentiment signals yet — CSAT (Voice), reply classification (Liaison) or advocacy events feed this component.' };
  }
  const notes: string[] = [];
  const parts: number[] = [];

  const csatAll = [...cases.map((c) => c.csat ?? 3), ...feedbackScores];
  if (csatAll.length) {
    const avg = csatAll.reduce((a, b) => a + b, 0) / csatAll.length;
    parts.push(((avg - 1) / 4) * 100);
    notes.push(`avg CSAT ${avg.toFixed(1)}/5 over ${csatAll.length} response(s)`);
  }
  if (replies.length) {
    const avgReply = replies.reduce((a, r) => a + (r.replySentiment === 'positive' ? 90 : r.replySentiment === 'negative' ? 15 : 50), 0) / replies.length;
    parts.push(avgReply);
    const pos = replies.filter((r) => r.replySentiment === 'positive').length;
    const neg = replies.filter((r) => r.replySentiment === 'negative').length;
    notes.push(`${replies.length} classified repl${replies.length === 1 ? 'y' : 'ies'} (90d): ${pos} positive, ${neg} negative`);
  }
  let score = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 50;
  if (advocacy > 0) { score += 10; notes.push('advocacy/renewal goodwill on record'); }
  return { score: clamp(score), evidence: notes.join('; ') || 'No sentiment signals' };
}

/** Commercial stability (10%): contract status + renewal proximity + payment health. */
async function scoreCommercial(accountId: string): Promise<HealthComponentScore> {
  const contracts = await db.contract.findMany({ where: { accountId } });
  if (contracts.length === 0) {
    return { score: 30, evidence: 'No active contract on record — Relay should create it at handoff.' };
  }
  const active = contracts.filter((c) => ['active', 'renewing', 'renewed'].includes(c.status));
  if (active.length === 0) {
    return { score: 10, evidence: `Contract status: ${contracts[0].status} — commercial relationship at risk.` };
  }
  let score = active[0].autoRenew ? 85 : 70;
  const notes = [active[0].autoRenew ? 'auto-renew on' : 'manual renewal'];
  const renewal = active.map((c) => c.renewalDate).filter((d): d is Date => d != null).sort((a, b) => a.getTime() - b.getTime())[0];
  if (renewal) {
    const days = Math.round((renewal.getTime() - Date.now()) / DAY);
    if (days < 0) { score -= 40; notes.push(`renewal date passed ${-days}d ago`); }
    else if (days <= 30) { score -= 15; notes.push(`renewal in ${days}d — confirm early`); }
    else if (days <= 90) { notes.push(`renewal in ${days}d`); }
    else { notes.push(`renewal in ${days}d`); }
  } else {
    notes.push('no renewal date set');
  }
  return { score: clamp(score), evidence: notes.join(', ') };
}

/** External risk (5%, inverse): adverse research signals (Sage / Pulse).
 *  Reads `external_signal` lifecycle events — funding stalls, layoffs,
 *  leadership changes, acquisitions, competitor moves — with 90-day decay:
 *  a fresh adverse signal costs 35 points, fading linearly to zero at 90d.
 *  Positive signals (funding round, expansion news) add back up to 10. */
async function scoreExternalRisk(accountId: string): Promise<HealthComponentScore> {
  const since = new Date(Date.now() - 90 * DAY);
  const [signals, churnSignals] = await Promise.all([
    db.lifecycleEvent.findMany({
      where: { accountId, eventType: 'external_signal', createdAt: { gte: since } },
      select: { payload: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    db.lifecycleEvent.findFirst({
      where: { accountId, eventType: 'churn_recorded', createdAt: { gte: new Date(Date.now() - 90 * DAY) } },
      select: { id: true },
    }),
  ]);

  const notes: string[] = [];
  let score = 100;
  let adverseCount = 0;
  let positiveCount = 0;
  for (const s of signals) {
    let parsed: { signalType?: string; direction?: string; note?: string } = {};
    try { parsed = JSON.parse(s.payload ?? '{}') as typeof parsed; } catch { /* ignore */ }
    const direction = parsed.direction ?? (parsed.signalType && ['funding_stall', 'layoffs', 'leadership_change', 'acquisition', 'competitor_move', 'regulatory'].includes(parsed.signalType) ? 'risk' : 'info');
    if (direction !== 'risk' && direction !== 'positive') continue;
    // Linear decay: full weight when fresh, zero at 90 days.
    const ageDays = (Date.now() - s.createdAt.getTime()) / DAY;
    const weight = Math.max(0, 1 - ageDays / 90);
    if (direction === 'risk') {
      adverseCount++;
      score -= 35 * weight;
      notes.push(`${parsed.signalType ?? 'risk'}: ${(parsed.note ?? '').slice(0, 60)}${ageDays < 1 ? ' (new)' : ` (${Math.round(ageDays)}d ago)`}`);
    } else {
      positiveCount++;
      score += 5 * weight;
      notes.push(`${parsed.signalType ?? 'positive'}: ${(parsed.note ?? '').slice(0, 60)}`);
    }
  }
  if (churnSignals) {
    score -= 30;
    notes.push('recent churn signal on record — re-validate before expansion motions');
  }
  if (adverseCount === 0 && positiveCount === 0 && !churnSignals) {
    return { score: 100, evidence: 'No external signals recorded. Record Sage research via Pulse → record external signal so funding/leadership/competitor risk is monitored.' };
  }
  return {
    score: clamp(score),
    evidence: notes.length ? notes.slice(0, 5).join('; ') : 'Signals on record (aged out of the 90d window)',
  };
}

function deriveState(overall: number, accountState: string, prevState: string | null, renewalSoon: boolean, expandedRecently: boolean): HealthState {
  if (accountState === 'churned') return 'churned';
  if (accountState === 'opted_out') return 'opted_out';
  if (expandedRecently) return 'expanded';
  if (renewalSoon && overall >= 60) return 'renewing';
  if (overall >= 75) return 'healthy';
  if (overall >= 60) return 'monitor';
  if (overall >= 40) return 'at_risk';
  const wasBad = prevState === 'at_risk' || prevState === 'critical';
  if (wasBad && overall >= 30) return 'recovering';
  return 'critical';
}

function recommend(state: HealthState, accountState: string): { action: string; playbook: string | null } {
  switch (state) {
    case 'critical': return { action: 'Account is critical — run the save playbook now and assign an executive owner.', playbook: 'win_back' };
    case 'at_risk': return { action: 'Health is at risk — open the health breakdown, fix the weakest component first.', playbook: 'service_recovery' };
    case 'recovering': return { action: 'Recovering — keep the intervention cadence and re-check in 7 days.', playbook: null };
    case 'monitor': return { action: 'Monitor — schedule an adoption check-in and verify outcomes are on track.', playbook: 'activation_nudge' };
    case 'renewing': return { action: 'Renewal window — generate the value proof pack and confirm renewal terms.', playbook: 'renewal_save' };
    case 'expanded': return { action: 'Recently expanded — capture the advocacy story while value is fresh.', playbook: 'advocacy_request' };
    case 'healthy': return { action: accountState === 'prospect' ? 'Healthy prospect — advance the deal or start onboarding readiness.' : 'Healthy — consider evidence-based expansion or an advocacy ask.', playbook: null };
    default: return { action: 'No action available in this state.', playbook: null };
  }
}

/** Compute (and persist) a health snapshot for one account. */
export async function computeHealthSnapshot(accountId: string, actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null } = { actorType: 'agent', actorId: 'pulse' }): Promise<HealthBreakdown | null> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    include: { contracts: { select: { renewalDate: true } } },
  });
  if (!account) return null;

  const [outcomeProgress, adoptionDepth, stakeholderCoverage, supportFriction, relationshipSentiment, commercialStability, externalRisk] =
    await Promise.all([
      scoreOutcomes(accountId),
      scoreAdoption(accountId),
      scoreStakeholders(accountId),
      scoreSupport(accountId),
      scoreSentiment(accountId),
      scoreCommercial(accountId),
      scoreExternalRisk(accountId),
    ]);

  const overall = clamp(
    outcomeProgress.score * 0.25 +
    adoptionDepth.score * 0.20 +
    stakeholderCoverage.score * 0.15 +
    supportFriction.score * 0.15 +
    relationshipSentiment.score * 0.10 +
    commercialStability.score * 0.10 +
    externalRisk.score * 0.05,
  );

  const renewalDates = account.contracts.map((c) => c.renewalDate).filter((d): d is Date => d != null);
  const daysToRenewal = renewalDates.length
    ? Math.min(...renewalDates.map((d) => (d.getTime() - Date.now()) / DAY))
    : Infinity;
  const renewalSoon = daysToRenewal <= 60;
  const expandedRecently = await db.lifecycleEvent.findFirst({
    where: { accountId, eventType: 'expansion_accepted', createdAt: { gte: new Date(Date.now() - 30 * DAY) } },
  });

  const prev = await db.customerHealthSnapshot.findFirst({
    where: { accountId },
    orderBy: { computedAt: 'desc' },
  });
  const state = deriveState(overall, account.state, prev?.state ?? null, renewalSoon, Boolean(expandedRecently));
  const rec = recommend(state, account.state);

  await db.customerHealthSnapshot.create({
    data: {
      accountId,
      overall,
      state,
      prevState: prev?.state ?? null,
      outcomeProgress: outcomeProgress.score,
      adoptionDepth: adoptionDepth.score,
      stakeholderCoverage: stakeholderCoverage.score,
      supportFriction: supportFriction.score,
      relationshipSentiment: relationshipSentiment.score,
      commercialStability: commercialStability.score,
      externalRisk: externalRisk.score,
      evidence: JSON.stringify({
        outcomeProgress: outcomeProgress.evidence,
        adoptionDepth: adoptionDepth.evidence,
        stakeholderCoverage: stakeholderCoverage.evidence,
        supportFriction: supportFriction.evidence,
        relationshipSentiment: relationshipSentiment.evidence,
        commercialStability: commercialStability.evidence,
        externalRisk: externalRisk.evidence,
      }),
      recommendedAction: rec.action,
      recommendedPlaybook: rec.playbook,
    },
  });

  if (!prev || prev.state !== state || Math.abs(prev.overall - overall) >= 10) {
    await recordEvent({
      eventType: 'health_changed',
      accountId,
      entityType: 'account',
      entityId: accountId,
      actorType: actor.actorType,
      actorId: actor.actorId ?? 'pulse',
      summary: `Health ${prev ? `${prev.state}(${prev.overall})` : '—'} → ${state}(${overall})`,
      payload: { from: prev?.state ?? null, to: state, fromScore: prev?.overall ?? null, toScore: overall },
    });
  }

  return {
    overall,
    state,
    components: { outcomeProgress, adoptionDepth, stakeholderCoverage, supportFriction, relationshipSentiment, commercialStability, externalRisk },
    recommendedAction: rec.action,
    recommendedPlaybook: rec.playbook,
  };
}

/** Pulse sweep: recompute every account, return the portfolio deltas. */
export async function sweepAllAccounts() {
  const accounts = await db.account.findMany({ select: { id: true, name: true } });
  const results: Array<{ account: string; overall: number; state: string }> = [];
  for (const a of accounts) {
    const snapshot = await computeHealthSnapshot(a.id);
    if (snapshot) results.push({ account: a.name, overall: snapshot.overall, state: snapshot.state });
  }
  return { swept: results.length, results };
}
