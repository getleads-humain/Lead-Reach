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
    const dataCompletenessBefore = lead.dataCompleteness || 0;

    if (emptyFields.length === 0) {
      return NextResponse.json({
        lead,
        fieldsEnriched: [],
        dataPointsFound: 0,
        message: 'Lead already has all trackable fields filled',
      });
    }

    // ── 1. Web research (best-effort; failures degrade to LLM knowledge) ──
    // Multi-query: a single "company information" query rarely surfaces
    // addresses / tech stack / contact channels at once, so we fan out to
    // targeted queries when those field groups are actually empty.
    let webData = '';
    let webDataFound = false;
    try {
      const seenSnippets = new Set<string>();
      const addResults = (results: Array<{ title?: string; snippet?: string }>) => {
        for (const r of results) {
          const line = `${r.title || ''}: ${r.snippet || ''}`.trim();
          if (!line || line === ':') continue;
          const key = line.slice(0, 120);
          if (seenSnippets.has(key)) continue;
          seenSnippets.add(key);
          webData += line + '\n';
        }
        if (results.length > 0) webDataFound = true;
      };

      // Query 1 — general company profile
      const generalQuery = focus === 'contacts'
        ? `${lead.companyName} decision maker CEO founder email phone linkedin`
        : `${lead.companyName} ${lead.industry || ''} company information revenue employees`;
      const general = await exaSearch(generalQuery, 5);
      if (general.success && general.data.length > 0) addResults(general.data);

      const contactishEmpty = ['keyContactEmail', 'ceoEmail', 'phoneMain', 'generalEmail', 'supportEmail', 'linkedinPersonUrl', 'keyContactName']
        .some(f => emptyFields.includes(f));
      const addressishEmpty = ['hqAddress', 'postalCode', 'stateProvince', 'city'].some(f => emptyFields.includes(f));
      const techishEmpty = ['techStack', 'legalName', 'foundingYear', 'ownershipType'].some(f => emptyFields.includes(f));

      // Query 2 — targeted contact search (when contact gaps exist)
      if (focus !== 'contacts' && contactishEmpty) {
        const contactRes = await exaSearch(
          `${lead.companyName} ${lead.city || ''} headquarters office address contact email phone`,
          4,
        );
        if (contactRes.success && contactRes.data.length > 0) addResults(contactRes.data);
      }

      // Query 3 — tech/locations search (when tech gaps exist)
      if (techishEmpty || addressishEmpty) {
        const techRes = await exaSearch(
          `${lead.companyName} technology stack office address "${lead.city || lead.country || ''}"`,
          4,
        );
        if (techRes.success && techRes.data.length > 0) addResults(techRes.data);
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
      `You are a B2B data enrichment specialist. Fill in missing company fields based on the provided research data. Be factual — use null for anything you cannot determine. Always respond in English and return ONLY a valid JSON object.

ENTITY-CONSISTENCY RULES (critical):
- The target entity is the SPECIFIC regional business "${lead.companyName}" located in ${lead.city || 'its listed city'}, ${lead.country || 'its listed country'} — NOT its global parent or sibling entities.
- Location fields (hqAddress, city, stateProvince, postalCode) must describe THIS entity's office in the ${lead.city || 'listed city'} region. A global parent's headquarters address (e.g. a London or NYC HQ for a regional firm) is WRONG for this lead — use null instead.
- Emails/phones must belong to this entity's regional domain/office, not the global one, unless the regional entity genuinely uses the parent domain.
- When web results refer to a different entity with a similar name, use null for that field.`,
      `COMPANY: ${lead.companyName}
INDUSTRY: ${lead.industry || 'Unknown'}
WEBSITE: ${lead.website || 'Unknown'}
CITY: ${lead.city || 'Unknown'}, ${lead.country || 'Unknown'}

WEB RESEARCH DATA:
${webData || 'No web data available — use your training knowledge'}

FIELDS TO FILL:
${emptyFields.join(', ')}

Respond ONLY with a JSON object containing the filled fields. Use null for fields you cannot determine for THIS specific entity.`,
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
      fieldsAttempted: emptyFields,
      summary: fieldsEnriched.length > 0
        ? `Filled ${fieldsEnriched.length} field${fieldsEnriched.length === 1 ? '' : 's'} (${fieldsEnriched.join(', ')})${webDataFound ? ' using live web research' : ''}. Data completeness: ${dataCompletenessBefore}% → ${(updatedLead as unknown as { dataCompleteness?: number }).dataCompleteness ?? dataCompletenessBefore}%.`
        : `No new fields could be verified from ${webDataFound ? 'the web research' : 'available data'}. ${emptyFields.length} field${emptyFields.length === 1 ? ' is' : 's are'} still empty (personal emails and direct lines are rarely public).`,
    });
  } catch (error) {
    console.error('Error enriching lead:', error);
    return NextResponse.json({ error: 'Failed to enrich lead' }, { status: 500 });
  }
}
