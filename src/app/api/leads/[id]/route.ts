import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

/**
 * GET /api/leads/[id] — fetch a single lead (with campaign name).
 * Used by the lead-detail panel to refresh itself after enrichment.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const lead = await db.lead.findUnique({
      where: { id },
      include: { campaign: { select: { name: true } } },
    });
    if (!lead) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }
    return NextResponse.json({ lead });
  } catch (error) {
    console.error('Error fetching lead:', error);
    return NextResponse.json({ error: 'Failed to fetch lead' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();

    const existing = await db.lead.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    const allowedFields = [
      'companyName', 'legalName', 'website', 'industry', 'subIndustry',
      'sicCode', 'naicsCode', 'hqAddress', 'city', 'stateProvince', 'country', 'postalCode',
      'phoneMain', 'phoneDirect', 'generalEmail', 'supportEmail',
      'ceoName', 'ceoEmail', 'keyContactName', 'keyContactTitle', 'keyContactEmail',
      'employeeCount', 'revenueEstimate', 'foundingYear', 'ownershipType',
      'bantBudget', 'bantAuthority', 'bantNeed', 'bantTimeline', 'bantSummary',
      'linkedinUrl', 'twitterHandle', 'facebookPage', 'techStack',
      'leadScore', 'leadTier', 'firmographicScore', 'intentScore', 'reachabilityScore', 'strategicScore', 'dataCompleteness',
      'stage', 'notes', 'sources',
    ];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updateData[field] = body[field];
      }
    }

    // Stage transition timestamps
    if (body.stage === 'qualified' && existing.stage !== 'qualified') {
      updateData.qualifiedAt = new Date();
    }
    if (body.stage === 'contacted' && existing.stage !== 'contacted') {
      updateData.contactedAt = new Date();
    }
    if (body.stage === 'enriched' && existing.stage !== 'enriched') {
      updateData.enrichedAt = new Date();
    }

    // ── FIX: Sync campaign counters when stage changes ──
    // This ensures campaign.leadsQualified, leadsContacted, leadsResponded
    // stay accurate when leads are moved between stages manually.
    if (body.stage && body.stage !== existing.stage) {
      const oldStage = existing.stage;
      const newStage = body.stage as string;

      // Decrement old stage counter
      if (oldStage === 'enriched' || oldStage === 'qualified') {
        // Was qualified, now moving away
        if (oldStage === 'qualified' && newStage !== 'qualified') {
          await db.campaign.update({
            where: { id: existing.campaignId },
            data: { leadsQualified: { decrement: 1 } },
          });
        }
      }

      // Increment new stage counter
      if (newStage === 'qualified') {
        await db.campaign.update({
          where: { id: existing.campaignId },
          data: { leadsQualified: { increment: 1 } },
        });
      }
      if (newStage === 'contacted' && oldStage !== 'contacted') {
        await db.campaign.update({
          where: { id: existing.campaignId },
          data: { leadsContacted: { increment: 1 } },
        });
      }
      if (newStage === 'engaged' && oldStage !== 'engaged') {
        // "Responded" = moved to engaged stage
        await db.campaign.update({
          where: { id: existing.campaignId },
          data: { leadsResponded: { increment: 1 } },
        });
      }

      // Handle reverse transitions (moving back to earlier stages)
      if (oldStage === 'contacted' && newStage !== 'contacted') {
        await db.campaign.update({
          where: { id: existing.campaignId },
          data: { leadsContacted: { decrement: 1 } },
        });
      }
      if (oldStage === 'engaged' && newStage !== 'engaged') {
        await db.campaign.update({
          where: { id: existing.campaignId },
          data: { leadsResponded: { decrement: 1 } },
        });
      }
    }

    const lead = await db.lead.update({
      where: { id },
      data: updateData,
    });

    // ── Revenue Lifecycle OS hooks (event-first, doc §6.2) ──────────────
    // 1. A human-confirmed closed_won triggers the Relay handoff FIRST:
    //    account (identity-resolved), buying committee, opportunity,
    //    contract and onboarding plan (Relay emits its own events).
    // 2. Then the stage change itself becomes an immutable LifecycleEvent —
    //    emitted after conversion so it lands on the account timeline.
    if (body.stage && body.stage !== existing.stage) {
      try {
        if (body.stage === 'closed_won') {
          const { convertWonLead } = await import('@/lib/lifecycle/conversion');
          await convertWonLead(id, { actorType: 'user', actorId: null });
        }
        const { recordEvent } = await import('@/lib/lifecycle/events');
        const linked = await db.lead.findUnique({ where: { id }, select: { accountId: true } });
        await recordEvent({
          eventType: 'lead_stage_changed',
          accountId: linked?.accountId ?? existing.accountId,
          entityType: 'lead',
          entityId: id,
          actorType: 'user',
          actorId: null,
          summary: `Lead "${existing.displayName || existing.companyName}": ${existing.stage} → ${body.stage}`,
          payload: { from: existing.stage, to: body.stage },
        });
      } catch (hookError) {
        // The stage change itself succeeded — a lifecycle hook failure must
        // never block the user's pipeline action; it is logged for ops.
        console.error('[leads/[id] PUT] lifecycle hook failed:', hookError);
      }
    }

    return NextResponse.json(lead);
  } catch (error) {
    console.error('Error updating lead:', error);
    return NextResponse.json({ error: 'Failed to update lead' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    const existing = await db.lead.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }

    await db.lead.delete({ where: { id } });

    await db.campaign.update({
      where: { id: existing.campaignId },
      data: { leadsFound: { decrement: 1 } },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting lead:', error);
    return NextResponse.json({ error: 'Failed to delete lead' }, { status: 500 });
  }
}
