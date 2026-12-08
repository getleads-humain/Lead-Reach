/**
 * Contract engine — Relay agent (doc Gap 3 / §5.2 #5).
 * ==================================================================
 *
 * Contracts previously froze at handoff (status "active", default terms,
 * heuristic value). This engine gives the full commercial lifecycle:
 *
 *   - status transitions: draft → active → renewing → renewed / expired / cancelled
 *   - value, renewal date, billing cycle and auto-renew edits
 *   - account.mrr stays in sync with the real contract value (no more
 *     employee-count bands once the signed value is known)
 *   - renewal bookkeeping events that health + metrics consume
 *
 * The estimateMrr() band in conversion.ts remains only as the transparent
 * starting hypothesis until a signed value replaces it.
 */

import { db } from '@/lib/db';
import { recordEvent } from './events';
import { CONTRACT_STATUSES, type ContractStatus } from './types';

export interface UpdateContractInput {
  contractId: string;
  status?: string;
  value?: number | null;
  renewalDate?: Date | null;
  billingCycle?: string | null;
  autoRenew?: boolean | null;
  terms?: Record<string, unknown> | null;
}

export interface ContractMutationResult {
  ok: boolean;
  reason?: string;
  contract?: {
    id: string; accountId: string; name: string; status: string;
    value: number; renewalDate: string | null; billingCycle: string; autoRenew: boolean;
  };
  accountMrrSynced?: number;
}

/** Allowed status transitions — forward commercial lifecycle; history via events.
 *  A contract may renew directly from active (customer signs early / auto-renew). */
const FORWARD: Record<string, string[]> = {
  draft: ['active', 'cancelled'],
  active: ['renewing', 'renewed', 'expired', 'cancelled'],
  renewing: ['renewed', 'expired', 'cancelled', 'active'],
  renewed: ['active', 'cancelled'],
  expired: ['renewed', 'cancelled'],
  cancelled: [],
};

/** Monthly-equivalent MRR from a contract value (annual values ÷ 12). */
export function monthlyEquivalent(value: number, billingCycle: string): number {
  if (billingCycle === 'annual') return Math.round(value / 12);
  if (billingCycle === 'quarterly') return Math.round(value / 3);
  return Math.round(value);
}

/** Update a contract and keep account.mrr in sync with the signed value. */
export async function updateContract(
  input: UpdateContractInput,
  actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null } = { actorType: 'agent', actorId: 'relay' },
): Promise<ContractMutationResult> {
  const existing = await db.contract.findUnique({ where: { id: input.contractId }, include: { account: { select: { name: true } } } });
  if (!existing) return { ok: false, reason: 'Contract not found' };

  let status = existing.status as ContractStatus;
  if (input.status) {
    if (!CONTRACT_STATUSES.includes(input.status as ContractStatus)) {
      return { ok: false, reason: `status must be one of ${CONTRACT_STATUSES.join('|')}` };
    }
    const next = input.status as ContractStatus;
    if (next !== existing.status) {
      const allowed = FORWARD[existing.status] ?? [];
      if (!allowed.includes(next)) {
        return { ok: false, reason: `Transition ${existing.status} → ${next} is not part of the contract lifecycle (${allowed.join(', ') || 'terminal state'})` };
      }
      status = next;
    }
  }

  const value = input.value != null && Number.isFinite(input.value) ? Math.max(0, input.value) : existing.value;
  const billingCycle = input.billingCycle && ['monthly', 'quarterly', 'annual'].includes(input.billingCycle) ? input.billingCycle : existing.billingCycle;
  const autoRenew = input.autoRenew != null ? input.autoRenew : existing.autoRenew;
  const renewalDate = input.renewalDate !== undefined ? input.renewalDate : existing.renewalDate;

  const updated = await db.contract.update({
    where: { id: input.contractId },
    data: {
      status,
      value,
      billingCycle,
      autoRenew,
      ...(renewalDate !== undefined ? { renewalDate } : {}),
      ...(input.terms ? { terms: JSON.stringify(input.terms) } : {}),
    },
  });

  // ── Account MRR sync: the signed contract is the source of truth ──
  const monthly = monthlyEquivalent(value, billingCycle);
  const account = await db.account.findUnique({ where: { id: existing.accountId } });
  let mrrSynced: number | undefined;
  if (account && ['active', 'renewing', 'renewed'].includes(status)) {
    if (account.mrr !== monthly) {
      await db.account.update({ where: { id: account.id }, data: { mrr: monthly } });
      mrrSynced = monthly;
    }
  }

  // ── Account renewal date follows the contract ──
  if (renewalDate && account && account.renewalDate?.getTime() !== renewalDate.getTime()) {
    await db.account.update({ where: { id: account.id }, data: { renewalDate } });
  }

  const statusChanged = status !== existing.status;
  const materialChange = statusChanged || value !== existing.value || autoRenew !== existing.autoRenew
    || (renewalDate?.getTime() ?? null) !== (existing.renewalDate?.getTime() ?? null);
  if (materialChange) {
    await recordEvent({
      eventType: status === 'renewed' && statusChanged ? 'contract_renewed' : 'contract_updated',
      accountId: existing.accountId,
      entityType: 'contract',
      entityId: updated.id,
      actorType: actor.actorType,
      actorId: actor.actorId ?? 'relay',
      summary: statusChanged
        ? `Contract "${updated.name}" ${existing.status} → ${status} ($${value.toLocaleString()} / ${billingCycle})`
        : `Contract "${updated.name}" updated: $${value.toLocaleString()} / ${billingCycle}${mrrSynced != null ? `, account MRR synced to $${monthly.toLocaleString()}` : ''}`,
      payload: {
        from: existing.status, to: status, fromValue: existing.value, toValue: value,
        mrrSynced: mrrSynced ?? null,
      },
    });
  }

  return {
    ok: true,
    reason: statusChanged ? `Status ${existing.status} → ${status}` : 'Updated',
    contract: {
      id: updated.id, accountId: updated.accountId, name: updated.name, status: updated.status,
      value: updated.value, renewalDate: updated.renewalDate?.toISOString() ?? null,
      billingCycle: updated.billingCycle, autoRenew: updated.autoRenew,
    },
    accountMrrSynced: mrrSynced,
  };
}

/** Portfolio view: every contract with account context. */
export async function listContracts() {
  const contracts = await db.contract.findMany({
    include: { account: { select: { id: true, name: true, state: true, mrr: true } } },
    orderBy: { renewalDate: 'asc' },
    take: 500,
  });
  const now = new Date();
  return contracts.map((c) => ({
    id: c.id,
    accountId: c.accountId,
    accountName: c.account.name,
    accountState: c.account.state,
    name: c.name,
    status: c.status,
    value: c.value,
    billingCycle: c.billingCycle,
    autoRenew: c.autoRenew,
    renewalDate: c.renewalDate?.toISOString() ?? null,
    daysToRenewal: c.renewalDate ? Math.round((c.renewalDate.getTime() - now.getTime()) / 86400000) : null,
    terms: c.terms ? safeJson(c.terms) : null,
    updatedAt: c.updatedAt.toISOString(),
  }));
}

/** Scheduled maintenance: auto-mark contracts expired once the renewal date
 *  passes without renewal (Gap 6 cron job) — evidence event, never silent. */
export async function expireOverdueContracts(
  actor: { actorType: 'user' | 'agent' | 'system'; actorId?: string | null } = { actorType: 'system', actorId: 'lifecycle-cron' },
): Promise<{ expired: number }> {
  const now = new Date();
  const overdue = await db.contract.findMany({
    where: { status: { in: ['active', 'renewing'] }, renewalDate: { lt: now } },
    take: 200,
  });
  let expired = 0;
  for (const c of overdue) {
    await db.contract.update({ where: { id: c.id }, data: { status: 'expired', autoRenew: false } });
    await recordEvent({
      eventType: 'contract_updated',
      accountId: c.accountId,
      entityType: 'contract',
      entityId: c.id,
      summary: `Contract "${c.name}" auto-expired: renewal date ${c.renewalDate!.toISOString().slice(0, 10)} passed without renewal`,
      payload: { from: c.status, to: 'expired' },
      actorType: actor.actorType,
      actorId: actor.actorId ?? 'lifecycle-cron',
    });
    expired++;
  }
  return { expired };
}

function safeJson(text: string): unknown {
  try { return JSON.parse(text); } catch { return text; }
}
