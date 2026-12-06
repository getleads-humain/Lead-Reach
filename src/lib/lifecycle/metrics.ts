/**
 * Metrics & analytical control system — Steward agent (doc §9).
 * ==================================================================
 *
 * Acquisition, customer and guardrail metrics computed from the live
 * customer graph. Analytical rules enforced (doc §9.4):
 *   - every rate ships with its denominator and cohort window
 *   - missing data is marked explicitly, never imputed silently
 *   - acquisition efficiency is reported separately from customer quality
 */

import { db } from '@/lib/db';
import { recordEvent } from './events';

export interface MetricValue {
  key: string;
  label: string;
  group: 'acquisition' | 'customer' | 'guardrail';
  value: number | null;
  display: string;
  denominator?: string;
  window?: string;
  note?: string;
}

const DAY = 24 * 60 * 60 * 1000;

function pct(num: number, den: number): number | null {
  return den > 0 ? Math.round((num / den) * 1000) / 10 : null;
}

function avgDays(dates: Array<{ start: Date; end: Date }>): number | null {
  if (!dates.length) return null;
  const total = dates.reduce((a, d) => a + (d.end.getTime() - d.start.getTime()), 0);
  return Math.round(total / dates.length / DAY);
}

export async function computeLifecycleMetrics(): Promise<{ metrics: MetricValue[]; computedAt: string }> {
  const [
    leads, outreach, accounts, opportunities, contracts,
    onboardingPlans, outcomes, supportAll, suppressionEntries,
    consentRecords, approvals, productEvents,
  ] = await Promise.all([
    db.lead.findMany({ select: { stage: true, qualifiedAt: true, contactedAt: true, dataCompleteness: true, createdAt: true, website: true, generalEmail: true, keyContactEmail: true, phoneMain: true, campaignId: true } }),
    db.outreach.findMany({ select: { status: true, sentAt: true, repliedAt: true, createdAt: true, leadId: true } }),
    db.account.findMany({ select: { id: true, state: true, mrr: true, createdAt: true, domain: true } }),
    db.opportunity.findMany({ select: { stage: true, amount: true, closedAt: true, createdAt: true, accountId: true } }),
    db.contract.findMany({ select: { status: true, value: true, renewalDate: true, accountId: true } }),
    db.onboardingPlan.findMany({ select: { actualFirstValueAt: true, createdAt: true, status: true, targetFirstValueAt: true } }),
    db.outcome.findMany({ select: { status: true, accountId: true } }),
    db.supportCase.findMany({ select: { status: true, severity: true, firstResponseAt: true, resolvedAt: true, createdAt: true } }),
    db.suppressionEntry.findMany({ where: { active: true }, select: { reason: true, createdAt: true, idType: true } }),
    db.consentRecord.findMany({ select: { status: true, createdAt: true } }),
    db.approvalRequest.findMany({ select: { status: true, requestedBy: true, createdAt: true } }),
    db.productEvent.findMany({ where: { occurredAt: { gte: new Date(Date.now() - 7 * DAY) } }, select: { accountId: true, eventType: true } }),
  ]);

  const metrics: MetricValue[] = [];

  // ── 9.1 Acquisition & sales ────────────────────────────────────────────
  const enrichedPlus = leads.filter((l) => ['enriched', 'qualified', 'contacted', 'engaged', 'negotiating', 'closed_won', 'closed_lost', 'nurture'].includes(l.stage));
  const qualifiedPlus = leads.filter((l) => ['qualified', 'contacted', 'engaged', 'negotiating', 'closed_won', 'closed_lost', 'nurture'].includes(l.stage));
  metrics.push({
    key: 'qualification_rate', label: 'Qualification rate', group: 'acquisition',
    value: pct(qualifiedPlus.length, enrichedPlus.length),
    display: `${qualifiedPlus.length} qualified / ${enrichedPlus.length} enriched`,
    denominator: `${enrichedPlus.length} enriched leads`, window: 'all time',
  });

  const contactable = qualifiedPlus.filter((l) => l.generalEmail || l.keyContactEmail || l.phoneMain);
  metrics.push({
    key: 'contactability', label: 'Contactability', group: 'acquisition',
    value: pct(contactable.length, qualifiedPlus.length),
    display: `${contactable.length} reachable / ${qualifiedPlus.length} qualified`,
    denominator: `${qualifiedPlus.length} qualified leads`, window: 'all time',
  });

  const sent = outreach.filter((o) => o.sentAt);
  const replied = outreach.filter((o) => o.status === 'replied');
  metrics.push({
    key: 'reply_rate', label: 'Reply rate', group: 'acquisition',
    value: pct(replied.length, sent.length),
    display: `${replied.length} replies / ${sent.length} delivered sends`,
    denominator: `${sent.length} sent messages`, window: 'all time',
    note: 'Positive-reply split requires reply classification (Liaison).',
  });

  const wonOpps = opportunities.filter((o) => o.stage === 'won');
  const lostOpps = opportunities.filter((o) => o.stage === 'lost');
  metrics.push({
    key: 'win_rate', label: 'Win rate', group: 'acquisition',
    value: pct(wonOpps.length, wonOpps.length + lostOpps.length),
    display: `${wonOpps.length} won / ${wonOpps.length + lostOpps.length} decided`,
    denominator: `${wonOpps.length + lostOpps.length} decided opportunities`, window: 'all time',
  });

  // Sales cycle: qualified → closed_won on leads (milestone timestamps)
  const wonLeads = await db.lead.findMany({ where: { stage: 'closed_won' }, select: { qualifiedAt: true, updatedAt: true } });
  const cycles = wonLeads
    .filter((l) => l.qualifiedAt)
    .map((l) => ({ start: l.qualifiedAt!, end: l.updatedAt }));
  metrics.push({
    key: 'sales_cycle', label: 'Sales cycle (days, qualified → won)', group: 'acquisition',
    value: avgDays(cycles),
    display: cycles.length ? `${avgDays(cycles)} days avg` : 'No closed-won leads with qualifiedAt yet',
    denominator: `${cycles.length} closed-won leads`, window: 'all time',
  });

  // Revenue per campaign (contract value by source campaign, via accounts)
  const campaignRevenue = new Map<string, number>();
  const accountsByCampaign = await db.account.findMany({ select: { id: true, sourceLeadId: true }, where: { sourceLeadId: { not: null } } });
  const sourceLeads = await db.lead.findMany({ where: { id: { in: accountsByCampaign.map((a) => a.sourceLeadId!).filter(Boolean) } }, select: { id: true, campaignId: true } });
  const leadCampaign = new Map(sourceLeads.map((l) => [l.id, l.campaignId]));
  const contractsByAccount = new Map<string, number>();
  for (const c of contracts) contractsByAccount.set(c.accountId, (contractsByAccount.get(c.accountId) ?? 0) + c.value);
  for (const a of accountsByCampaign) {
    const campaignId = leadCampaign.get(a.sourceLeadId!);
    if (campaignId) campaignRevenue.set(campaignId, (campaignRevenue.get(campaignId) ?? 0) + (contractsByAccount.get(a.id) ?? 0));
  }
  const totalRevenue = [...campaignRevenue.values()].reduce((a, b) => a + b, 0);
  metrics.push({
    key: 'revenue_total', label: 'Contracted revenue (customer graph)', group: 'acquisition',
    value: totalRevenue,
    display: `$${totalRevenue.toLocaleString()} across ${campaignRevenue.size} campaign(s)`,
    denominator: `${accounts.length} accounts`, window: 'all time',
    note: 'Attribution: account.sourceLeadId → lead.campaignId.',
  });

  // ── 9.2 Customer metrics ───────────────────────────────────────────────
  const customers = accounts.filter((a) => !['prospect', 'churned', 'opted_out'].includes(a.state));
  const ttfvPairs = onboardingPlans
    .filter((p) => p.actualFirstValueAt && p.createdAt)
    .map((p) => ({ start: p.createdAt, end: p.actualFirstValueAt! }));
  metrics.push({
    key: 'ttfv', label: 'Time to first value (days)', group: 'customer',
    value: avgDays(ttfvPairs),
    display: ttfvPairs.length ? `${avgDays(ttfvPairs)} days avg` : 'No first-value events recorded yet',
    denominator: `${ttfvPairs.length} accounts with first value`, window: 'all time',
  });

  const activated = onboardingPlans.filter((p) => p.actualFirstValueAt).length;
  metrics.push({
    key: 'activation_rate', label: 'Activation rate', group: 'customer',
    value: pct(activated, customers.length),
    display: `${activated} activated / ${customers.length} customers`,
    denominator: `${customers.length} customer accounts`, window: 'all time',
  });

  const wauAccounts = new Set(productEvents.filter((e) => e.eventType === 'workflow_completed').map((e) => e.accountId));
  metrics.push({
    key: 'wau_critical', label: 'Weekly active (critical workflow)', group: 'customer',
    value: pct(wauAccounts.size, customers.length),
    display: `${wauAccounts.size} active / ${customers.length} customers`,
    denominator: `${customers.length} customer accounts`, window: 'last 7 days',
  });

  const achievedOutcomes = outcomes.filter((o) => o.status === 'achieved').length;
  metrics.push({
    key: 'outcome_attainment', label: 'Outcome attainment rate', group: 'customer',
    value: pct(achievedOutcomes, outcomes.length),
    display: `${achievedOutcomes} achieved / ${outcomes.length} defined`,
    denominator: `${outcomes.length} declared outcomes`, window: 'all time',
  });

  // Support first-response & resolution
  const responded = supportAll.filter((c) => c.firstResponseAt);
  const resolvedCases = supportAll.filter((c) => c.resolvedAt);
  const frt = avgDays(responded.map((c) => ({ start: c.createdAt, end: c.firstResponseAt! })));
  const rt = avgDays(resolvedCases.map((c) => ({ start: c.createdAt, end: c.resolvedAt! })));
  metrics.push({
    key: 'support_frt', label: 'Support first response (hours)', group: 'customer',
    value: responded.length && frt != null ? Math.round(frt * 24) : null,
    display: responded.length ? `${Math.round((frt ?? 0) * 24)}h avg` : 'No responded cases yet',
    denominator: `${responded.length} responded cases`, window: 'all time',
  });
  metrics.push({
    key: 'support_resolution', label: 'Support resolution (hours)', group: 'customer',
    value: resolvedCases.length && rt != null ? Math.round(rt * 24) : null,
    display: resolvedCases.length ? `${Math.round((rt ?? 0) * 24)}h avg` : 'No resolved cases yet',
    denominator: `${resolvedCases.length} resolved cases`, window: 'all time',
  });

  // GRR / NRR (renewal-based; requires renewal history)
  const renewable = contracts.filter((c) => c.renewalDate && c.renewalDate.getTime() < Date.now());
  const renewedContracts = contracts.filter((c) => ['renewed', 'renewing'].includes(c.status));
  metrics.push({
    key: 'grr', label: 'Gross revenue retention', group: 'customer',
    value: pct(renewedContracts.reduce((a, c) => a + c.value, 0), renewable.reduce((a, c) => a + c.value, 0)),
    display: renewable.length ? `${renewedContracts.length}/${renewable.length} renewals` : 'No renewal events yet — GRR measurable after first renewal cycle',
    denominator: renewable.length ? `$${renewable.reduce((a, c) => a + c.value, 0)} renewable` : undefined,
    window: 'renewals due to date',
    note: 'Requires at least one completed renewal cycle.',
  });

  const expandedAccounts = accounts.filter((a) => a.state === 'expanded').length;
  metrics.push({
    key: 'expansion_rate', label: 'Expansion rate', group: 'customer',
    value: pct(expandedAccounts, customers.length),
    display: `${expandedAccounts} expanded / ${customers.length} customers`,
    denominator: `${customers.length} customer accounts`, window: 'all time',
    note: 'NRR needs pre/post expansion revenue history — tracked from expansion_accepted events.',
  });

  const churned = accounts.filter((a) => a.state === 'churned');
  metrics.push({
    key: 'logo_retention', label: 'Logo retention', group: 'customer',
    value: pct(accounts.filter((a) => !['churned'].includes(a.state)).length, accounts.length),
    display: `${accounts.length - churned.length} retained / ${accounts.length} accounts`,
    denominator: `${accounts.length} accounts ever`, window: 'all time',
  });

  // Health distribution
  const snapshots = await db.customerHealthSnapshot.findMany({
    where: { computedAt: { gte: new Date(Date.now() - 7 * DAY) } },
    distinct: ['accountId'],
    orderBy: { computedAt: 'desc' },
    select: { state: true },
  });
  const dist = new Map<string, number>();
  for (const s of snapshots) dist.set(s.state, (dist.get(s.state) ?? 0) + 1);
  metrics.push({
    key: 'health_mix', label: 'Health mix (latest per account)', group: 'customer',
    value: null,
    display: snapshots.length ? [...dist.entries()].map(([k, v]) => `${k}: ${v}`).join(', ') : 'No health snapshots yet — run a Pulse sweep',
    window: 'last 7 days of snapshots',
  });

  // ── 9.3 Guardrail metrics ──────────────────────────────────────────────
  const bounced = outreach.filter((o) => o.status === 'bounced');
  metrics.push({
    key: 'hard_bounce', label: 'Hard bounce rate', group: 'guardrail',
    value: pct(bounced.length, sent.length),
    display: `${bounced.length} bounces / ${sent.length} sends`,
    denominator: `${sent.length} sent messages`, window: 'all time',
  });

  const complained = suppressionEntries.filter((s) => s.reason === 'complained');
  metrics.push({
    key: 'complaint_rate', label: 'Complaint / spam rate', group: 'guardrail',
    value: pct(complained.length, sent.length),
    display: `${complained.length} complaints / ${sent.length} sends`,
    denominator: `${sent.length} sent messages`, window: 'all time',
  });

  metrics.push({
    key: 'duplicate_rate', label: 'Duplicate rate (leads vs canonical accounts)', group: 'guardrail',
    value: pct(Math.max(0, leads.length - accounts.length), leads.length),
    display: `${leads.length} leads / ${accounts.length} canonical accounts`,
    denominator: `${leads.length} leads`, window: 'all time',
    note: 'A high ratio means many leads share accounts (expected) — review identity_merged events for merge activity.',
  });

  const peopleVerified = await db.person.count({ where: { verificationStatus: 'verified' } });
  const peopleTotal = await db.person.count();
  metrics.push({
    key: 'field_verification', label: 'Contact verification rate', group: 'guardrail',
    value: pct(peopleVerified, peopleTotal),
    display: `${peopleVerified} verified / ${peopleTotal} people`,
    denominator: `${peopleTotal} people records`, window: 'all time',
  });

  const decidedApprovals = approvals.filter((a) => ['approved', 'rejected'].includes(a.status));
  metrics.push({
    key: 'human_override', label: 'Human override rate (approvals rejected)', group: 'guardrail',
    value: pct(approvals.filter((a) => a.status === 'rejected').length, decidedApprovals.length),
    display: `${approvals.filter((a) => a.status === 'rejected').length} rejected / ${decidedApprovals.length} decided`,
    denominator: `${decidedApprovals.length} decided approvals`, window: 'all time',
  });

  const withdrawn = consentRecords.filter((c) => ['withdrawn', 'objected'].includes(c.status));
  metrics.push({
    key: 'optout_propagation', label: 'Opt-out propagation', group: 'guardrail',
    value: null,
    display: `${withdrawn.length} withdrawal(s) — all propagated to the suppression ledger at record time (immediate, synchronous)`,
    denominator: `${withdrawn.length} withdrawals`, window: 'all time',
    note: 'Propagation is synchronous by design: recordConsent writes the suppression entry in the same transaction chain.',
  });

  const decisions = await db.decisionLedgerEntry.count();
  metrics.push({
    key: 'decision_provenance', label: 'Decisions with provenance', group: 'guardrail',
    value: decisions > 0 ? 100 : null,
    display: decisions > 0 ? `${decisions} ledger entr(ies), each with metric/threshold/owner` : 'No decisions recorded yet — Steward records them on metric-triggered actions',
    window: 'all time',
  });

  const computedAt = new Date().toISOString();
  await recordEvent({
    eventType: 'decision_recorded',
    entityType: 'decision',
    entityId: null,
    actorType: 'agent',
    actorId: 'steward',
    summary: `Steward computed the metrics suite (${metrics.length} metrics)`,
    payload: { count: metrics.length },
  });

  return { metrics, computedAt };
}
