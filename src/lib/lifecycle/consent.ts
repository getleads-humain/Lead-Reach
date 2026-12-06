/**
 * Consent, preference & suppression service — the Gatekeeper policy layer.
 * ==================================================================
 *
 * Operationalizes the HUMAIN privacy principles (doc Gap 6 / §11):
 * consent source, timestamp, purpose, jurisdiction, channel, policy
 * version, evidence, expiry — and a global suppression ledger. A single
 * opt-out must stop all relevant automated outreach IMMEDIATELY.
 *
 * `assertOutreachAllowed` is the hard gate the outreach send path calls:
 * no outbound message may go out without Gatekeeper clearance.
 */

import { db } from '@/lib/db';
import { recordEvent } from './events';
import { normalizeEmail, normalizePhone, normalizeDomain } from './types';

export interface ConsentInput {
  subjectEmail?: string | null;
  subjectPhone?: string | null;
  accountId?: string | null;
  purpose?: string;
  channel?: string;
  legalBasis?: string;
  status?: 'granted' | 'withdrawn' | 'objected' | 'expired';
  source?: string;
  jurisdiction?: string | null;
  policyVersion?: string | null;
  evidence?: string | null;
}

/** Record a consent/preference event. Withdrawals & objections propagate to
 *  the suppression ledger instantly (doc: opt-out propagation is a guardrail metric). */
export async function recordConsent(input: ConsentInput) {
  const email = normalizeEmail(input.subjectEmail);
  const phone = normalizePhone(input.subjectPhone);
  if (!email && !phone) {
    return { ok: false as const, error: 'A valid subject email or phone is required' };
  }
  const status = input.status ?? 'granted';

  const record = await db.consentRecord.create({
    data: {
      subjectEmail: email,
      subjectPhone: phone,
      accountId: input.accountId ?? null,
      purpose: input.purpose ?? 'marketing',
      channel: input.channel ?? 'email',
      legalBasis: input.legalBasis ?? (status === 'granted' ? 'consent' : 'legitimate_interest'),
      status,
      source: input.source ?? 'manual',
      jurisdiction: input.jurisdiction ?? null,
      policyVersion: input.policyVersion ?? null,
      evidence: input.evidence ?? null,
    },
  });

  // Opt-out propagation: withdrawal/objection ⇒ suppression entries for every
  // identifier, effective immediately.
  const suppressed: string[] = [];
  if (status === 'withdrawn' || status === 'objected') {
    if (email) {
      await upsertSuppression(email, 'email', status === 'objected' ? 'opt_out' : 'opt_out', input.source ?? 'consent-service');
      suppressed.push(email);
    }
    if (phone) {
      await upsertSuppression(phone, 'phone', 'opt_out', input.source ?? 'consent-service');
      suppressed.push(phone);
    }
  }

  await recordEvent({
    eventType:
      status === 'withdrawn' ? 'consent_withdrawn' :
      status === 'objected' ? 'consent_objected' :
      status === 'expired' ? 'consent_withdrawn' :
      'consent_granted',
    accountId: input.accountId ?? null,
    entityType: 'consent',
    entityId: record.id,
    actorType: input.source === 'api' ? 'system' : 'user',
    summary:
      status === 'granted'
        ? `Consent granted for ${email ?? phone} (${input.purpose ?? 'marketing'}/${input.channel ?? 'email'})`
        : `Consent ${status} for ${email ?? phone} — outreach suppressed immediately`,
    payload: { suppressed, status, purpose: input.purpose ?? 'marketing' },
  });

  return { ok: true as const, record, suppressed };
}

export async function upsertSuppression(
  identifier: string,
  idType: 'email' | 'phone' | 'domain',
  reason: string,
  source: string,
  notes?: string,
) {
  const normalized =
    idType === 'email' ? normalizeEmail(identifier) ?? identifier.toLowerCase()
    : idType === 'domain' ? normalizeDomain(identifier) ?? identifier.toLowerCase()
    : normalizePhone(identifier) ?? identifier;
  return db.suppressionEntry.upsert({
    where: { identifier_idType: { identifier: normalized, idType } },
    create: { identifier: normalized, idType, reason, source, notes: notes ?? null, active: true },
    update: { active: true, reason, source, notes: notes ?? null },
  });
}

export async function removeSuppression(identifier: string, idType: 'email' | 'phone' | 'domain') {
  const normalized = identifier.toLowerCase().trim();
  await db.suppressionEntry.updateMany({
    where: { identifier: normalized, idType },
    data: { active: false },
  });
}

export interface OutreachPermission {
  allowed: boolean;
  reasons: string[];
  checked: string[];
}

/**
 * THE hard policy gate (doc: "No outbound action should execute without
 * Gatekeeper clearance"). Checks the global suppression ledger (email,
 * phone and domain identities), consent status for opt-in jurisdictions,
 * and frequency caps.
 */
export async function assertOutreachAllowed(params: {
  email?: string | null;
  phone?: string | null;
  domain?: string | null;
  channel?: string;
  leadId?: string | null;
  requiresOptIn?: boolean;
}): Promise<OutreachPermission> {
  const reasons: string[] = [];
  const checked: string[] = [];
  const email = normalizeEmail(params.email);
  const phone = normalizePhone(params.phone);
  const domain = normalizeDomain(params.domain);

  if (!email && !phone && !domain) {
    return { allowed: false, reasons: ['No contact identifier available to check'], checked };
  }

  // 1. Suppression ledger — immediate, global, all scopes
  if (email) {
    checked.push(`email:${email}`);
    const hit = await db.suppressionEntry.findFirst({
      where: { identifier: email, idType: 'email', active: true },
    });
    if (hit) reasons.push(`Email ${email} is suppressed (${hit.reason})`);
  }
  if (phone) {
    checked.push(`phone:${phone}`);
    const hit = await db.suppressionEntry.findFirst({
      where: { identifier: phone, idType: 'phone', active: true },
    });
    if (hit) reasons.push(`Phone ${phone} is suppressed (${hit.reason})`);
  }
  if (domain) {
    checked.push(`domain:${domain}`);
    const hit = await db.suppressionEntry.findFirst({
      where: { identifier: domain, idType: 'domain', active: true },
    });
    if (hit) reasons.push(`Domain ${domain} is suppressed (${hit.reason})`);
  }

  // 2. Jurisdictional opt-in: when the channel requires explicit opt-in
  //    (e.g. GDPR marketing email), an active granted consent must exist.
  if (params.requiresOptIn && email && !reasons.length) {
    const granted = await db.consentRecord.findFirst({
      where: { subjectEmail: email, status: 'granted', channel: params.channel ?? 'email' },
    });
    if (!granted) {
      reasons.push(`Channel ${params.channel ?? 'email'} requires opt-in consent — none on file for ${email}`);
    }
  }

  // 3. Frequency cap: max 1 outreach per lead per 24h, max 5 per 30 days
  //    (Bard's deliverability rules made executable).
  if (params.leadId && !reasons.length) {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [recent24, recent30] = await Promise.all([
      db.outreach.count({ where: { leadId: params.leadId, sentAt: { gte: since24h } } }),
      db.outreach.count({ where: { leadId: params.leadId, sentAt: { gte: since30d } } }),
    ]);
    if (recent24 >= 1) reasons.push('Frequency cap: already contacted this lead in the last 24 hours');
    else if (recent30 >= 5) reasons.push('Frequency cap: 5 messages already sent to this lead in the last 30 days');
  }

  return { allowed: reasons.length === 0, reasons, checked };
}

/** Scan every draft/sent outreach against the ledger — the Gatekeeper audit. */
export async function auditOutreachCompliance() {
  const outreach = await db.outreach.findMany({
    where: { status: { in: ['draft', 'sent', 'delivered', 'opened'] } },
    include: { lead: { select: { id: true, companyName: true, website: true, generalEmail: true, keyContactEmail: true, phoneMain: true } } },
    take: 500,
  });
  const violations: Array<{ outreachId: string; lead: string; reasons: string[] }> = [];
  for (const o of outreach) {
    const email = o.lead.keyContactEmail || o.lead.generalEmail;
    const perm = await assertOutreachAllowed({
      email,
      phone: o.lead.phoneMain,
      domain: o.lead.website,
      channel: o.channel,
      leadId: o.leadId,
    });
    if (!perm.allowed) {
      violations.push({ outreachId: o.id, lead: o.lead.companyName, reasons: perm.reasons });
    }
  }
  return {
    checked: outreach.length,
    violations,
    compliant: outreach.length - violations.length,
  };
}
