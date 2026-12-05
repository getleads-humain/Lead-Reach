/**
 * Web Data Enrichment — Enrich tab "Web Data Enrichment" task
 * ==============================================================================
 * POST /api/leads/enrich   body: { leadId, focus?: 'all' | 'contacts' }
 *
 * 1. Real web research (Exa search → page read best-effort)
 * 2. LLM fills ONLY whitelisted, currently-empty columns
 * 3. Scores recomputed deterministically (dataCompleteness/leadScore/tier)
 * 4. Returns the updated lead so the UI can refresh immediately
 */
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { exaSearch, webRead } from '@/lib/agent-reach-bridge';
import { callLLMForJSON, MODEL_PRIMARY } from '@/lib/llm';
import {
  FILLABLE_FIELDS,
  CONTACT_FIELDS,
  emptyFieldsOf,
  nextStage,
  refreshDerivedScores,
  sanitizeEnrichmentPayload,
} from '@/lib/leads/scoring';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { leadId, focus = 'all' } = body as { leadId?: string; focus?: 'all' | 'contacts' };

    if (!leadId) {
      return NextResponse.json({ error: 'leadId is required' }, { status: 400 });
    }

    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }

    const leadRecord = lead as unknown as Record<string, unknown>;
    const allowed = focus === 'contacts' ? CONTACT_FIELDS : FILLABLE_FIELDS;
    const emptyFields = emptyFieldsOf(leadRecord, allowed);

    if (emptyFields.length === 0) {
      return NextResponse.json({
        lead,
        fieldsEnriched: [],
        dataPointsFound: 0,
        message: 'Lead already has all trackable fields filled',
      });
    }

    // ── 1. Web research (best-effort; failures degrade to LLM knowledge) ──
    let webData = '';
    let webDataFound = false;
    try {
      const contactQuery = focus === 'contacts'
        ? `${lead.companyName} decision maker CEO founder email phone linkedin`
        : `${lead.companyName} ${lead.industry || ''} company information revenue employees`;
      const searchResult = await exaSearch(contactQuery, 5);
      if (searchResult.success && searchResult.data.length > 0) {
        webData = searchResult.data.map(r => `${r.title}: ${r.snippet}`).join('\n');
        webDataFound = true;
      }

      if (focus === 'all' && lead.website) {
        const webResult = await webRead(lead.website, 'text');
        if (webResult.success && webResult.data.content) {
          webData += '\n' + webResult.data.content.slice(0, 3000);
        }
      }
    } catch (err) {
      console.warn('[leads/enrich] web research degraded:', err instanceof Error ? err.message : err);
    }

    // ── 2. LLM fill (whitelisted) ─────────────────────────────────────────
    const enrichedData = await callLLMForJSON<Record<string, unknown>>(
      `You are a B2B data enrichment specialist. Fill in missing company fields based on the provided research data. Be factual — use null for anything you cannot determine. Always respond in English and return ONLY a valid JSON object.`,
      `COMPANY: ${lead.companyName}
INDUSTRY: ${lead.industry || 'Unknown'}
WEBSITE: ${lead.website || 'Unknown'}
CITY: ${lead.city || 'Unknown'}, ${lead.country || 'Unknown'}

WEB RESEARCH DATA:
${webData || 'No web data available — use your training knowledge'}

FIELDS TO FILL:
${emptyFields.join(', ')}

Respond ONLY with a JSON object containing the filled fields. Use null for fields you cannot determine.`,
      { temperature: 0.2, maxTokens: 3000, model: MODEL_PRIMARY, thinkingBudget: 'standard' },
    ) || {};

    // Whitelist guard: only empty + allowed columns ever reach Prisma
    const payload = sanitizeEnrichmentPayload(leadRecord, enrichedData, allowed);
    const fieldsEnriched = Object.keys(payload);

    let updatedLead = lead;

    if (fieldsEnriched.length > 0) {
      // ── 3. Deterministic score recompute on the post-fill state ──
      const postFill = { ...leadRecord, ...payload };
      const { dataCompleteness, leadScore, leadTier } = refreshDerivedScores(postFill);
      const stage = nextStage(lead.stage, leadScore);

      updatedLead = await db.lead.update({
        where: { id: leadId },
        data: {
          ...payload,
          dataCompleteness,
          leadScore,
          leadTier,
          stage,
          enrichedAt: new Date(),
          ...(stage === 'qualified' && !lead.qualifiedAt ? { qualifiedAt: new Date() } : {}),
        },
      });
    }

    return NextResponse.json({
      lead: updatedLead,
      fieldsEnriched,
      dataPointsFound: fieldsEnriched.length,
      webDataFound,
    });
  } catch (error) {
    console.error('Error enriching lead:', error);
    return NextResponse.json({ error: 'Failed to enrich lead' }, { status: 500 });
  }
}
