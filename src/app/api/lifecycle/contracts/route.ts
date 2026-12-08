import { NextRequest, NextResponse } from 'next/server';
import { listContracts, updateContract } from '@/lib/lifecycle/contracts';

/**
 * GET   /api/lifecycle/contracts — the commercial book (doc Gap 3):
 *         every contract with account context and renewal proximity.
 * PATCH /api/lifecycle/contracts — update a contract:
 *         { contractId, status?, value?, renewalDate?, billingCycle?, autoRenew? }
 *
 * Contracts previously froze at handoff ("active", default terms). Now the
 * full lifecycle is real: active → renewing → renewed / expired / cancelled,
 * with account.mrr syncing to the signed value.
 */
export async function GET() {
  try {
    const contracts = await listContracts();
    return NextResponse.json({ contracts });
  } catch (error) {
    console.error('[lifecycle/contracts GET] failed:', error);
    return NextResponse.json({ error: 'Failed to list contracts' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const value = body.value !== undefined && body.value !== '' ? Number(body.value) : undefined;
    const result = await updateContract(
      {
        contractId: String(body.contractId ?? ''),
        ...(body.status != null ? { status: String(body.status) } : {}),
        ...(value !== undefined && Number.isFinite(value) ? { value } : {}),
        ...(body.renewalDate !== undefined
          ? { renewalDate: body.renewalDate ? new Date(String(body.renewalDate)) : null }
          : {}),
        ...(body.billingCycle != null ? { billingCycle: String(body.billingCycle) } : {}),
        ...(body.autoRenew !== undefined ? { autoRenew: Boolean(body.autoRenew) } : {}),
      },
      { actorType: 'user', actorId: null },
    );
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json({ ok: true, contract: result.contract, accountMrrSynced: result.accountMrrSynced ?? null, reason: result.reason });
  } catch (error) {
    console.error('[lifecycle/contracts PATCH] failed:', error);
    return NextResponse.json({ error: 'Failed to update contract' }, { status: 500 });
  }
}
