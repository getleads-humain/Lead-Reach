/**
 * lead.enrich — BANT Enrichment task (Enrich tab)
 * ==============================================================================
 * POST /api/leads/ai-enrich   body: { leadId, ...lead context }
 *
 * 1. Loads the full lead from DB (falls back to provided context)
 * 2. AI infers BANT attributes (Budget, Authority, Need, Timeline)
 * 3. Results are PERSISTED to the lead's bant* columns so they survive
 *    panel reloads (previously they were display-only and lost)
 * 4. Returns { result, persisted } so the UI can refresh the lead
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { aiEnrichLead } from '@/lib/ai-activate/engine';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const { leadId } = payload as { leadId?: string };

    // Prefer the authoritative DB record for context when available
    let leadRecord: Record<string, unknown> | null = null;
    if (leadId) {
      const lead = await db.lead.findUnique({ where: { id: leadId } });
      if (lead) leadRecord = lead as unknown as Record<string, unknown>;
    }

    const context = leadRecord
      ? {
          leadId: leadRecord.id,
          companyName: leadRecord.companyName,
          industry: leadRecord.industry,
          website: leadRecord.website,
          city: leadRecord.city,
          country: leadRecord.country,
          employeeCount: leadRecord.employeeCount,
          revenueEstimate: leadRecord.revenueEstimate,
          leadScore: leadRecord.leadScore,
          leadTier: leadRecord.leadTier,
          stage: leadRecord.stage,
          keyContactName: leadRecord.keyContactName,
          keyContactTitle: leadRecord.keyContactTitle,
          ceoName: leadRecord.ceoName,
          techStack: leadRecord.techStack,
          notes: leadRecord.notes,
        }
      : payload;

    const result = await aiEnrichLead(context as Parameters<typeof aiEnrichLead>[0]);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'AI call failed', action: 'lead.enrich' },
        { status: 502 }
      );
    }

    // Persist BANT to dedicated columns (only when we have a real lead)
    let persisted: boolean = false;
    if (leadId && leadRecord && result.data) {
      const d = result.data;
      try {
        await db.lead.update({
          where: { id: leadId },
          data: {
            bantBudget: d.inferredBudget || null,
            bantAuthority: d.inferredAuthority || null,
            bantNeed: d.inferredNeed || null,
            bantTimeline: d.inferredTimeline || null,
            bantSummary: d.suggestedApproach
              ? `${d.suggestedApproach}${d.talkingPoints?.length ? ` | Talking points: ${d.talkingPoints.join('; ')}` : ''}`.slice(0, 500)
              : (d.talkingPoints || []).join('; ').slice(0, 500) || null,
          },
        });
        persisted = true;
      } catch (err) {
        console.warn('[lead.enrich] BANT persist failed:', err);
      }
    }

    return NextResponse.json({
      action: 'lead.enrich',
      result: result.data,
      modelUsed: result.modelUsed,
      persisted,
      leadId: leadId || null,
    });
  } catch (error) {
    console.error('[lead.enrich] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
