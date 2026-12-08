/**
 * Relay agent — contract, billing & handoff (doc §5.2 #5).
 * ==================================================================
 *
 * Converts a won lead into the canonical customer graph:
 *   Lead (closed_won) ──▶ Account (identity-resolved, deduped by domain)
 *                         ├── Person[] (buying committee from lead contacts)
 *                         ├── Opportunity (stage: won, amount from pipeline)
 *                         ├── Contract (renewal date, terms snapshot)
 *                         ├── OnboardingPlan + milestones (Welcome template)
 *                         └── LifecycleEvent trail (handoff_completed …)
 *
 * Identity resolution (Gap 4): accounts deduplicate on the normalized
 * website domain; when a match exists the lead is LINKED, never duplicated.
 */

import { db } from '@/lib/db';
import { recordEvent } from './events';
import { normalizeDomain, normalizeEmail } from './types';

export interface ConversionResult {
  ok: boolean;
  accountId?: string;
  accountCreated?: boolean;
  linkedLeads?: number;
  peopleCreated?: number;
  created: string[];
  reason?: string;
}

/** Default onboarding template (Welcome agent regenerates per customer). */
const ONBOARDING_TEMPLATE: Array<{ title: string; description: string; offsetDays: number }> = [
  { title: 'Kickoff call & success plan agreed', description: 'Align on goals, owners, timeline and the definition of first value.', offsetDays: 3 },
  { title: 'Workspace provisioned & users invited', description: 'Product workspace created, team members invited, roles assigned.', offsetDays: 7 },
  { title: 'First campaign configured', description: 'ICP defined, first discovery campaign created and validated with the customer.', offsetDays: 14 },
  { title: 'First value event achieved', description: 'The activation milestone: the customer completes the critical first workflow.', offsetDays: 30 },
  { title: 'First outcomes review', description: 'Review measured value against the declared outcome targets.', offsetDays: 45 },
];

/** Parse Lead's string firmographics safely (stored as strings for precision). */
function toCount(value: string | null | undefined): number | null {
  if (value == null) return null;
  const n = parseInt(String(value).replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Estimate a starting MRR from lead signals.
 *
 *  Transparent heuristic — every account carries its basis in `notes` and
 *  the signed contract replaces it the moment Relay/DealDesk records the
 *  real value (contract engine syncs account.mrr from the signed value).
 *  Company revenue (revenueEstimate) refines the band; lead score modulates
 *  within it (a 80+ scored lead suggests the stronger package). */
function estimateMrr(lead: { revenueEstimate: string | null; employeeCount: string | null; leadScore: number }): { mrr: number; basis: string } {
  const employees = toCount(lead.employeeCount);
  const revenue = toCount(lead.revenueEstimate);
  // Band: employees first, then annual revenue (in USD) as a cross-check.
  let band: 'enterprise' | 'mid-market' | 'growth' | 'default';
  if ((employees != null && employees >= 5000) || (revenue != null && revenue >= 500_000_000)) band = 'enterprise';
  else if ((employees != null && employees >= 500) || (revenue != null && revenue >= 10_000_000)) band = 'mid-market';
  else if ((employees != null && employees >= 50) || (revenue != null && revenue >= 1_000_000)) band = 'growth';
  else band = 'default';
  const base = band === 'enterprise' ? 2500 : band === 'mid-market' ? 1000 : band === 'growth' ? 500 : 250;
  const bandLabel =
    band === 'enterprise' ? 'enterprise band (5000+ employees or $500M+ revenue)' :
    band === 'mid-market' ? 'mid-market band (500-4999 employees or $10M+ revenue)' :
    band === 'growth' ? 'growth band (50-499 employees or $1M+ revenue)' :
    'default band (<50 employees, unknown revenue)';
  // Lead-score modulation: ±20% within the band (documented, reversible).
  const modulation = lead.leadScore >= 80 ? 1.2 : lead.leadScore >= 60 ? 1.0 : 0.85;
  const mrr = Math.round(base * modulation);
  const modNote = modulation !== 1 ? ` lead-score ${lead.leadScore} modulation ×${modulation}` : '';
  return { mrr, basis: `${bandLabel}.${modNote} Replace with the signed value via Relay → update contract.` };
}

/**
 * Convert a closed_won lead into a customer account (or link to the
 * existing canonical account when identity resolves). Idempotent.
 */
export async function convertWonLead(leadId: string, actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null } = { actorType: 'agent', actorId: 'relay' }): Promise<ConversionResult> {
  const lead = await db.lead.findUnique({ where: { id: leadId }, include: { campaign: { select: { name: true } } } });
  if (!lead) return { ok: false, created: [], reason: 'Lead not found' };
  if (lead.stage !== 'closed_won') {
    return { ok: false, created: [], reason: `Lead is in stage "${lead.stage}" — only closed_won leads can be handed off` };
  }
  if (lead.accountId) {
    const existing = await db.account.findUnique({ where: { id: lead.accountId } });
    if (existing) {
      return { ok: true, accountId: existing.id, accountCreated: false, created: [], linkedLeads: 1, reason: `Lead already linked to account ${existing.name}` };
    }
  }

  const created: string[] = [];
  const domain = normalizeDomain(lead.website);

  // ── Identity resolution: find canonical account by domain, else by exact name ──
  let account = domain ? await db.account.findUnique({ where: { domain } }) : null;
  if (!account) {
    const byName = await db.account.findFirst({ where: { name: lead.companyName } });
    if (byName && (!domain || !byName.domain)) {
      // Same company name and no conflicting domain → same identity
      account = byName;
      if (domain && !account.domain) {
        await db.account.update({ where: { id: account.id }, data: { domain } });
        await recordEvent({
          eventType: 'identity_merged',
          accountId: account.id,
          entityType: 'account',
          entityId: account.id,
          actorType: actor.actorType,
          actorId: actor.actorId ?? 'relay',
          summary: `Domain ${domain} attached to existing account ${account.name} (name match)`,
        });
      }
    }
  }

  const isNewAccount = !account;
  if (isNewAccount) {
    const { mrr, basis } = estimateMrr(lead);
    account = await db.account.create({
      data: {
        name: lead.companyName,
        domain,
        industry: lead.industry,
        country: lead.country,
        city: lead.city,
        employeeCount: toCount(lead.employeeCount),
        state: 'onboarding',
        sourceLeadId: lead.id,
        mrr,
        notes: `MRR basis: ${basis}. Origin: campaign "${lead.campaign?.name ?? 'unknown'}".`,
      },
    });
    created.push('account');
    await recordEvent({
      eventType: 'account_created',
      accountId: account.id,
      entityType: 'account',
      entityId: account.id,
      actorType: actor.actorType,
      actorId: actor.actorId ?? 'relay',
      summary: `Customer account created for ${lead.companyName} (domain: ${domain ?? 'n/a'})`,
      payload: { mrr, mrrBasis: basis, sourceCampaign: lead.campaign?.name ?? null },
    });
  }
  if (!account) throw new Error('Account resolution failed unexpectedly');

  // ── Link the lead (and any sibling leads of the same company) to the account ──
  await db.lead.update({ where: { id: lead.id }, data: { accountId: account.id } });
  await recordEvent({
    eventType: 'lead_linked',
    accountId: account.id,
    entityType: 'lead',
    entityId: lead.id,
    actorType: actor.actorType,
    actorId: actor.actorId ?? 'relay',
    summary: `Won lead "${lead.displayName || lead.companyName}" linked to account ${account.name}`,
  });
  const siblings = await db.lead.findMany({
    where: { companyName: lead.companyName, id: { not: lead.id }, accountId: null },
    select: { id: true },
  });
  for (const s of siblings) {
    await db.lead.update({ where: { id: s.id }, data: { accountId: account.id } });
  }
  if (siblings.length) {
    await recordEvent({
      eventType: 'identity_merged',
      accountId: account.id,
      entityType: 'account',
      entityId: account.id,
      actorType: actor.actorType,
      actorId: actor.actorId ?? 'relay',
      summary: `${siblings.length} duplicate lead(s) of ${lead.companyName} merged into the canonical account`,
    });
  }

  // ── Buying committee from lead contact data ──
  let peopleCreated = 0;
  const committee: Array<{ name: string; title: string | null; email: string | null; role: string }> = [];
  if (lead.ceoName) committee.push({ name: lead.ceoName, title: 'CEO', email: lead.ceoEmail ? normalizeEmail(lead.ceoEmail) : null, role: 'economic_buyer' });
  if (lead.keyContactName) committee.push({ name: lead.keyContactName, title: lead.keyContactTitle ?? null, email: lead.keyContactEmail ? normalizeEmail(lead.keyContactEmail) : null, role: 'champion' });
  if (lead.personFullName && lead.leadType === 'person') committee.push({ name: lead.personFullName, title: lead.jobTitle ?? null, email: lead.personEmail ? normalizeEmail(lead.personEmail) : null, role: 'decision_maker' });
  for (const c of committee) {
    if (!c.name) continue;
    const existingPerson = c.email
      ? await db.person.findFirst({ where: { accountId: account.id, email: c.email } })
      : null;
    if (existingPerson) continue;
    await db.person.create({
      data: {
        accountId: account.id,
        fullName: c.name,
        jobTitle: c.title,
        email: c.email,
        committeeRole: c.role,
        sourceLeadId: lead.id,
        verificationStatus: c.email ? 'unverified' : 'unverified',
      },
    });
    peopleCreated++;
  }
  if (peopleCreated) created.push(`${peopleCreated} people`);

  // ── Opportunity (won) ──
  const hasOpp = await db.opportunity.findFirst({ where: { accountId: account.id, leadId: lead.id } });
  if (!hasOpp) {
    await db.opportunity.create({
      data: {
        accountId: account.id,
        leadId: lead.id,
        name: `${lead.companyName} — ${lead.campaign?.name ?? 'inbound'} deal`,
        problem: lead.bantNeed || lead.notes?.slice(0, 500) || null,
        stage: 'won',
        amount: (() => { const rev = toCount(lead.revenueEstimate); return rev ? Math.min(rev * 0.001, 250000) : 0; })(),
        probability: 100,
        nextStep: 'Kickoff call & success plan',
        nextStepDueAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        closedAt: new Date(),
      },
    });
    created.push('opportunity');
    await recordEvent({
      eventType: 'opportunity_won',
      accountId: account.id,
      entityType: 'opportunity',
      entityId: lead.id,
      actorType: actor.actorType,
      actorId: actor.actorId ?? 'relay',
      summary: `Opportunity marked won for ${lead.companyName}`,
    });
  }

  // ── Contract + renewal date ──
  const hasContract = await db.contract.findFirst({ where: { accountId: account.id } });
  if (!hasContract) {
    const renewal = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    const { mrr } = estimateMrr(lead);
    await db.contract.create({
      data: {
        accountId: account.id,
        name: `${lead.companyName} — annual subscription`,
        status: 'active',
        renewalDate: renewal,
        value: mrr * 12, // annual contract value (billingCycle: annual — consistent)
        billingCycle: 'annual',
        autoRenew: true,
        terms: JSON.stringify({
          source: 'Relay handoff (default terms)',
          mrr,
          note: 'Terms snapshot created at handoff — edit to reflect the signed agreement (Relay → update contract).',
        }),
      },
    });
    created.push('contract');
    await db.account.update({ where: { id: account.id }, data: { renewalDate: renewal } });
    await recordEvent({
      eventType: 'contract_signed',
      accountId: account.id,
      entityType: 'contract',
      entityId: account.id,
      actorType: actor.actorType,
      actorId: actor.actorId ?? 'relay',
      summary: `Contract created for ${lead.companyName} — renewal ${renewal.toISOString().slice(0, 10)} (default annual terms)`,
    });
  }

  // ── Onboarding plan from the Welcome template ──
  const hasPlan = await db.onboardingPlan.findUnique({ where: { accountId: account.id } });
  if (!hasPlan) {
    const plan = await db.onboardingPlan.create({
      data: {
        accountId: account.id,
        status: 'active',
        kickoffAt: new Date(),
        targetFirstValueAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    let order = 0;
    for (const m of ONBOARDING_TEMPLATE) {
      await db.onboardingMilestone.create({
        data: {
          planId: plan.id,
          title: m.title,
          description: m.description,
          order: order++,
          owner: 'Welcome agent',
          status: 'pending',
          dueDate: new Date(Date.now() + m.offsetDays * 24 * 60 * 60 * 1000),
        },
      });
    }
    created.push('onboarding plan + 5 milestones');
    await recordEvent({
      eventType: 'onboarding_started',
      accountId: account.id,
      entityType: 'onboarding',
      entityId: plan.id,
      actorType: actor.actorType,
      actorId: actor.actorId ?? 'relay',
      summary: `Onboarding plan started for ${lead.companyName} — target first value in 30 days`,
    });
  }

  await recordEvent({
    eventType: 'handoff_completed',
    accountId: account.id,
    entityType: 'account',
    entityId: account.id,
    actorType: actor.actorType,
    actorId: actor.actorId ?? 'relay',
    summary: `Relay handoff complete: ${lead.companyName} → ${created.join(', ') || 'existing structures verified'}`,
    payload: { accountCreated: isNewAccount, peopleCreated, siblingsMerged: siblings.length },
  });

  const linkedLeads = 1 + siblings.length;
  return {
    ok: true,
    accountId: account.id,
    accountCreated: isNewAccount,
    peopleCreated,
    linkedLeads,
    created,
  };
}

/** Backfill: convert every closed_won lead that has no account yet. */
export async function backfillWonLeads(actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null } = { actorType: 'agent', actorId: 'relay' }) {
  const wonLeads = await db.lead.findMany({
    where: { stage: 'closed_won', accountId: null },
    select: { id: true, companyName: true },
  });
  const results: Array<{ lead: string; ok: boolean; accountId?: string; reason?: string }> = [];
  for (const l of wonLeads) {
    const r = await convertWonLead(l.id, actor);
    results.push({ lead: l.companyName, ok: r.ok, accountId: r.accountId, reason: r.reason });
  }
  return { scanned: wonLeads.length, converted: results.filter((r) => r.ok).length, results };
}
