/**
 * Enrichment Orchestrator — LeadReach
 * ==================================================
 *
 * Inspired by Relevance AI's AI Workforce pattern.
 * Coordinates all 9 enrichment capabilities as a multi-agent
 * pipeline that processes leads through:
 *
 *   1. Data Gathering → Web research + field inference
 *   2. BANT Analysis → Budget, Authority, Need, Timeline
 *   3. Deep Scoring → 5-dimension lead qualification
 *   4. Predictive Analytics → Conversion + Deal size prediction
 *   5. Behavioral Profiling → Engagement mapping
 *   6. Intelligence → Alerts + Risk assessment
 *   7. Action Planning → Next steps recommendation
 *   8. Company Research → Deep competitive analysis
 *   9. Synthesis → Unified lead intelligence summary
 *
 * Each step is designed to:
 *   - Always produce meaningful results (never empty/null)
 *   - Use LLM when available, fall back to rich heuristics
 *   - Persist results to the lead record
 *   - Cache results for instant re-access
 *   - Run sequentially with rate-limit awareness
 */

import { db } from '@/lib/db';
import { callLLMForJSON, MODEL_PRIMARY } from '@/lib/llm';
import { exaSearch, webRead } from '@/lib/agent-reach-bridge';
import { cacheCapabilityResult, getCapabilityResult, invalidateLeadCache } from './cache';
import { generateCompanyIntelligence, inferIndustryFromName, INDUSTRY_DEAL_SIZES, INDUSTRY_TECH_STACKS, type CompanyIntelligence } from './company-intel';
import {
  FILLABLE_FIELDS,
  sanitizeEnrichmentPayload,
  refreshDerivedScores,
  nextStage,
  clampScore,
  compositeScore,
  mergeDimensionScores,
  getTierForScore,
} from '@/lib/leads/scoring';

// ============================================================
// Types
// ============================================================

export type EnrichmentCapability =
  | 'bant'
  | 'web_enrich'
  | 'ai_score'
  | 'next_action'
  | 'predict_conversion'
  | 'predict_deal'
  | 'behavioral_profile'
  | 'generate_alerts'
  | 'research_company';

export interface EnrichmentStepResult {
  capability: EnrichmentCapability;
  status: 'completed' | 'failed' | 'skipped' | 'cached';
  result: unknown;
  durationMs: number;
  modelUsed?: string;
  fieldsUpdated?: string[];
  cached?: boolean;
}

export interface EnrichmentOrchestrationResult {
  leadId: string;
  steps: EnrichmentStepResult[];
  totalDurationMs: number;
  fieldsEnriched: string[];
  overallStatus: 'success' | 'partial' | 'failed';
  updatedLead: Record<string, unknown>;
}

// ============================================================
// Enrichment Pipeline Configuration
// ============================================================

/**
 * Pipeline execution order — earlier steps provide data for later steps.
 * Steps marked 'parallel' can run concurrently.
 */
const PIPELINE_ORDER: EnrichmentCapability[] = [
  'web_enrich',       // 1. Fill missing data first (provides context for everything else)
  'bant',             // 2. BANT analysis (uses enriched data)
  'ai_score',         // 3. Score based on enriched + BANT data
  'research_company', // 4. Deep company research (uses all enriched context)
  'predict_conversion', // 5. Predict conversion (uses score + profile)
  'predict_deal',     // 6. Predict deal size (uses score + company data)
  'behavioral_profile', // 7. Build behavioral profile
  'generate_alerts',  // 8. Generate alerts from all signals
  'next_action',      // 9. Recommend next action (uses ALL above)
];

// ============================================================
// Individual Enrichment Processors
// ============================================================

/**
 * 1. BANT Enrichment — Infer Budget, Authority, Need, Timeline signals
 */
export async function processBANT(leadId: string): Promise<EnrichmentStepResult> {
  const start = Date.now();

  try {
    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) return { capability: 'bant', status: 'failed', result: null, durationMs: Date.now() - start };

    // Check cache
    const cached = getCapabilityResult(leadId, 'bant', {
      companyName: lead.companyName,
      industry: lead.industry,
      employeeCount: lead.employeeCount,
      revenueEstimate: lead.revenueEstimate,
      leadScore: lead.leadScore,
    });
    if (cached) {
      return { capability: 'bant', status: 'cached', result: cached, durationMs: Date.now() - start, cached: true };
    }

    const inferredIndustry = lead.industry || inferIndustryFromName(lead.companyName || '');

    // Build rich heuristic BANT first
    const heuristicResult = buildRichBANT(lead, inferredIndustry);

    // Try LLM enhancement
    let result = heuristicResult;

    try {
      const systemPrompt = `You are a senior B2B sales intelligence analyst specializing in BANT qualification. Analyze the given lead and produce BANT attributes grounded in the data provided. Be SPECIFIC — reference the company name, industry, and any available data. Where evidence is thin, say so in the evidence field and lower the confidence — do not fabricate specifics. Return ONLY valid JSON.`;

      const userPrompt = `Analyze this lead's BANT attributes:

COMPANY: ${lead.companyName}
INDUSTRY: ${inferredIndustry}
WEBSITE: ${lead.website || 'Not available'}
EMPLOYEES: ${lead.employeeCount || 'Not disclosed'}
REVENUE: ${lead.revenueEstimate || 'Not disclosed'}
CITY: ${lead.city || 'Unknown'}, ${lead.stateProvince || ''} ${lead.country || ''}
KEY CONTACT: ${lead.keyContactName || 'Not identified'}${lead.keyContactTitle ? ` (${lead.keyContactTitle})` : ''}
CEO: ${lead.ceoName || 'Not identified'}
TECH STACK: ${lead.techStack || 'Not disclosed'}
CURRENT SCORE: ${lead.leadScore}/100
STAGE: ${lead.stage}
TIER: ${lead.leadTier}

Return JSON:
{
  "bant": {
    "budget": { "level": "low|medium|high", "evidence": "1-2 sentences with specific reasoning", "confidence": 0.0-1.0, "estimatedBudget": "approximate annual budget range" },
    "authority": { "level": "decision-maker|influencer|end-user|unknown", "evidence": "1-2 sentences", "confidence": 0.0-1.0, "approachStrategy": "how to reach the decision-maker" },
    "need": { "level": "low|medium|high", "evidence": "1-2 sentences", "confidence": 0.0-1.0, "painPoint": "primary pain point hypothesis", "urgency": "why they might need this now" },
    "timeline": { "level": "immediate|quarter|6months|exploratory", "evidence": "1-2 sentences", "confidence": 0.0-1.0, "triggerEvent": "what might accelerate their timeline" }
  },
  "inferredFields": { "field": "value" for any null fields you can DETERMINE from the provided data (use only field names from the allowed list; omit fields you cannot determine) },
  "talkingPoints": ["3-5 specific conversation hooks referencing THIS company"],
  "suggestedApproach": "2-3 sentence recommended outreach approach mentioning ${lead.companyName}",
  "riskFactors": ["2-3 specific risks"],
  "opportunitySignals": ["2-3 specific opportunities"]
}`;

      const llmResult = await callLLMForJSON<{
        bant?: Record<string, any>;
        inferredFields?: Record<string, unknown>;
        talkingPoints?: string[];
        suggestedApproach?: string;
        riskFactors?: string[];
        opportunitySignals?: string[];
      }>(systemPrompt, userPrompt, {
        temperature: 0.3,
        maxTokens: 3000,
        model: MODEL_PRIMARY,
        thinkingBudget: 'standard',
      });

      if (llmResult && llmResult.bant) {
        // Merge LLM result with heuristic — LLM takes precedence
        result = {
          bant: {
            budget: (llmResult.bant.budget?.level && llmResult.bant.budget.level !== 'unknown')
              ? llmResult.bant.budget : heuristicResult.bant.budget,
            authority: (llmResult.bant.authority?.level && llmResult.bant.authority.level !== 'unknown')
              ? llmResult.bant.authority : heuristicResult.bant.authority,
            need: (llmResult.bant.need?.level && llmResult.bant.need.level !== 'unknown')
              ? llmResult.bant.need : heuristicResult.bant.need,
            timeline: (llmResult.bant.timeline?.level && llmResult.bant.timeline.level !== 'unknown')
              ? llmResult.bant.timeline : heuristicResult.bant.timeline,
          },
          inferredFields: { ...heuristicResult.inferredFields, ...(llmResult.inferredFields || {}) },
          talkingPoints: llmResult.talkingPoints?.length ? llmResult.talkingPoints : heuristicResult.talkingPoints,
          suggestedApproach: llmResult.suggestedApproach || heuristicResult.suggestedApproach,
          riskFactors: llmResult.riskFactors?.length ? llmResult.riskFactors : heuristicResult.riskFactors,
          opportunitySignals: llmResult.opportunitySignals?.length ? llmResult.opportunitySignals : heuristicResult.opportunitySignals,
        };
      }
    } catch (llmErr) {
      console.warn('[orchestrator] BANT LLM failed, using rich heuristic:', llmErr);
    }

    // Persist inferred fields — WHITELISTED through the canonical guard:
    // only currently-empty FILLABLE_FIELDS columns ever reach Prisma, and
    // the location-consistency check drops wrong-entity answers. (Raw
    // LLM keys previously reached db.lead.update directly — any invented
    // key crashed the update with a Prisma "Unknown argument" error.)
    const fieldsUpdated: string[] = [];
    const updateData: Record<string, unknown> = { enrichedAt: new Date() };
    if (lead.stage === 'new') updateData.stage = 'enriched';

    if (result.inferredFields && typeof result.inferredFields === 'object') {
      const payload = sanitizeEnrichmentPayload(
        lead as unknown as Record<string, unknown>,
        result.inferredFields as Record<string, unknown>,
        FILLABLE_FIELDS,
      );
      for (const [key, value] of Object.entries(payload)) {
        updateData[key] = value;
        fieldsUpdated.push(key);
      }
    }

    await db.lead.update({ where: { id: leadId }, data: updateData });

    // Cache the result
    cacheCapabilityResult(leadId, 'bant', result, {
      companyName: lead.companyName,
      industry: lead.industry,
      employeeCount: lead.employeeCount,
      revenueEstimate: lead.revenueEstimate,
      leadScore: lead.leadScore,
    });

    return { capability: 'bant', status: 'completed', result, durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY, fieldsUpdated };
  } catch (err) {
    console.error('[orchestrator] BANT failed:', err);
    return { capability: 'bant', status: 'failed', result: null, durationMs: Date.now() - start };
  }
}

/**
 * 2. Web Data Enrichment — Search web & fill missing lead fields
 */
export async function processWebEnrich(leadId: string): Promise<EnrichmentStepResult> {
  const start = Date.now();

  try {
    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) return { capability: 'web_enrich', status: 'failed', result: null, durationMs: Date.now() - start };

    const leadRecord = lead as unknown as Record<string, unknown>;

    // Canonical fillable set (kept in sync with /api/leads/enrich — the
    // orchestrator previously carried its own divergent list, so fields
    // like supportEmail/legalName were never even attempted here).
    const emptyFields = FILLABLE_FIELDS.filter(f =>
      leadRecord[f] === null || leadRecord[f] === undefined || leadRecord[f] === '' ||
      /^(null|none|n\/a|nan|unknown|not available|not found|-)$/i.test(String(leadRecord[f]).trim()),
    );

    // ── Web research (Exa search → page read best-effort) ──────────
    let webData = '';
    let webDataFound = false;
    try {
      const searchQuery = `${lead.companyName} ${lead.industry || ''} company information revenue employees contact`;
      const searchResult = await exaSearch(searchQuery.slice(0, 200), 5);
      if (searchResult.success && searchResult.data.length > 0) {
        webData = searchResult.data.map(r => `${r.title}: ${r.snippet}`).join('\n');
        webDataFound = true;
      }

      if (lead.website) {
        try {
          const webReadResult = await webRead(lead.website, 'text');
          if (webReadResult.success && webReadResult.data.content) {
            webData += '\n' + webReadResult.data.content.slice(0, 3000);
          }
        } catch { /* Website read failed */ }
      }
    } catch { /* Web search unavailable */ }

    const contextSection = webData
      ? `WEB RESEARCH DATA:\n${webData}\n\nUse the above web research data to fill fields accurately. Do NOT use fields you cannot verify from this data.`
      : `No web data was available. Use the company name "${lead.companyName}", website domain "${lead.website || 'N/A'}", and your training knowledge — but only for facts you are confident apply to THIS specific entity.`;

    const fieldsToFill = emptyFields.length > 0 ? emptyFields : [];

    if (fieldsToFill.length === 0) {
      return {
        capability: 'web_enrich', status: 'completed',
        result: { lead: JSON.parse(JSON.stringify(lead)), fieldsEnriched: [], dataPointsFound: 0, webDataFound },
        durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY, fieldsUpdated: [],
      };
    }

    const inferredIndustry = lead.industry || inferIndustryFromName(lead.companyName || '');

    let enrichedData: Record<string, unknown> = {};

    try {
      const enriched = await callLLMForJSON<Record<string, unknown>>(
        `You are a B2B data enrichment specialist. Fill in missing company fields based on the provided research data. Be factual — use null for anything you cannot determine. Return ONLY a valid JSON object.

ENTITY-CONSISTENCY RULES (critical):
- The target entity is the SPECIFIC business "${lead.companyName}" located in ${lead.city || 'its listed city'}, ${lead.country || 'its listed country'} — NOT its global parent or sibling entities.
- Location fields (hqAddress, city, stateProvince, postalCode) must describe THIS entity's office. A global parent's headquarters address is WRONG for this lead — use null instead.
- When web results refer to a different entity with a similar name, use null for that field.`,
        `COMPANY: ${lead.companyName}
INDUSTRY: ${inferredIndustry}
WEBSITE: ${lead.website || 'Unknown'}
CITY: ${lead.city || 'Unknown'}
COUNTRY: ${lead.country || 'Unknown'}

${contextSection}

FIELDS TO FILL:
${fieldsToFill.join(', ')}

Respond ONLY with a JSON object containing the filled fields. Use null for fields you cannot determine for THIS specific entity. Never guess personal emails or direct phone lines — they are almost never public.`,
        { temperature: 0.2, maxTokens: 3000, model: MODEL_PRIMARY, thinkingBudget: 'standard' }
      );

      if (enriched) enrichedData = enriched;
    } catch (llmErr) {
      console.warn('[orchestrator] Web enrich LLM failed:', llmErr);
    }

    // ── Whitelist guard (canonical): only currently-empty FILLABLE_FIELDS
    // columns reach Prisma; wrong-entity location answers are dropped. ──
    const payload = sanitizeEnrichmentPayload(leadRecord, enrichedData, FILLABLE_FIELDS);

    // Persist enriched fields + deterministic score refresh
    const updateData: Record<string, unknown> = { enrichedAt: new Date() };
    if (lead.stage === 'new') updateData.stage = 'enriched';

    const fieldsUpdated: string[] = Object.keys(payload);

    let updatedLead = lead;
    if (fieldsUpdated.length > 0) {
      const postFill = { ...leadRecord, ...payload };
      const { dataCompleteness, leadScore, leadTier } = refreshDerivedScores(postFill);
      const stage = nextStage(lead.stage, leadScore);
      updatedLead = await db.lead.update({
        where: { id: leadId },
        data: {
          ...payload,
          dataCompleteness,
          leadScore,
          leadTier: leadTier as string,
          stage,
          enrichedAt: new Date(),
          ...(stage === 'qualified' && !lead.qualifiedAt ? { qualifiedAt: new Date() } : {}),
        },
      }) as typeof lead;
    } else {
      await db.lead.update({ where: { id: leadId }, data: { enrichedAt: new Date() } });
    }

    const result = {
      lead: updatedLead ? JSON.parse(JSON.stringify(updatedLead)) : JSON.parse(JSON.stringify(lead)),
      fieldsEnriched: fieldsUpdated,
      dataPointsFound: fieldsUpdated.length,
      webDataFound,
    };

    return { capability: 'web_enrich', status: 'completed', result, durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY, fieldsUpdated };
  } catch (err) {
    console.error('[orchestrator] Web enrich failed:', err);
    return { capability: 'web_enrich', status: 'failed', result: null, durationMs: Date.now() - start };
  }
}

/**
 * 3. AI Deep Scoring — 5-dimension scoring with risk analysis
 */
export async function processAIScoring(leadId: string): Promise<EnrichmentStepResult> {
  const start = Date.now();

  try {
    const lead = await db.lead.findUnique({
      where: { id: leadId },
      include: {
        campaign: { select: { name: true, targetIndustry: true, targetLocation: true, targetCompanySize: true } },
        outreach: { take: 10, orderBy: { createdAt: 'desc' }, select: { channel: true, type: true, status: true, createdAt: true } },
      },
    });
    if (!lead) return { capability: 'ai_score', status: 'failed', result: null, durationMs: Date.now() - start };

    // Check cache
    const cached = getCapabilityResult(leadId, 'ai_score', { leadScore: lead.leadScore, stage: lead.stage });
    if (cached) {
      return { capability: 'ai_score', status: 'cached', result: cached, durationMs: Date.now() - start, cached: true };
    }

    const inferredIndustry = lead.industry || inferIndustryFromName(lead.companyName || '');
    const isLargeCompany = /201-500|501-1000|1001-5000|5000+/.test(lead.employeeCount || '');
    const hasWebsite = !!lead.website;
    const hasContact = !!lead.keyContactName;
    const hasEmail = !!(lead.keyContactEmail || lead.generalEmail);
    const hasTechStack = !!lead.techStack;

    // ── Heuristic baseline on the CANONICAL 4-dimension taxonomy ─────
    // (firmographic / intent / reachability / strategic — the DB columns).
    // The old heuristic scored a DIFFERENT taxonomy (technographic /
    // behavioral / situational / economic) and force-mapped it onto the
    // DB columns on write, producing numbers that meant something else.
    let heuristicFirmographic = 35;
    if (['Technology', 'Finance', 'Healthcare', 'SaaS', 'AI'].some(i => inferredIndustry.toLowerCase().includes(i.toLowerCase()))) heuristicFirmographic += 20;
    if (isLargeCompany) heuristicFirmographic += 15;
    if (hasWebsite) heuristicFirmographic += 10;
    heuristicFirmographic = Math.min(100, heuristicFirmographic);

    let heuristicReachability = 25;
    if (hasEmail) heuristicReachability += 25;
    if (hasContact) heuristicReachability += 15;
    if (lead.phoneMain) heuristicReachability += 10;
    if (lead.linkedinUrl) heuristicReachability += 10;
    heuristicReachability = Math.min(100, heuristicReachability);

    const stageScores: Record<string, number> = { new: 25, enriched: 35, qualified: 50, contacted: 60, engaged: 72, negotiating: 85, closed_won: 95, nurture: 30 };
    let heuristicIntent = stageScores[lead.stage] || 35;
    if (lead.lastContactDate) heuristicIntent += 8;
    heuristicIntent = Math.min(100, heuristicIntent);

    let heuristicStrategic = 30;
    if (lead.country) heuristicStrategic += 10;
    if (lead.city) heuristicStrategic += 5;
    if (inferredIndustry) heuristicStrategic += 10;
    if (isLargeCompany) heuristicStrategic += 15;
    if (lead.revenueEstimate) heuristicStrategic += 10;
    heuristicStrategic = Math.min(100, heuristicStrategic);

    // Canonical composite from the canonical weights — the old heuristic
    // used its own ad-hoc weights (0.25/0.15/0.30/0.15/0.15) so its
    // "overallScore" was not comparable to any other scoring path.
    const heuristicDimensions = {
      firmographicScore: { score: heuristicFirmographic, rationale: `${lead.companyName} operates in ${inferredIndustry}${lead.country ? ` based in ${lead.country}` : ''}. ${lead.employeeCount ? `Estimated ${lead.employeeCount} employees.` : 'Employee count unknown.'} ${hasWebsite ? 'Has web presence.' : 'No website on file.'}` },
      reachabilityScore: { score: heuristicReachability, rationale: `${hasContact ? `Contact: ${lead.keyContactName}.` : 'No key contact identified.'} ${hasEmail ? 'Email on file.' : 'No email address on file.'} ${lead.phoneMain ? 'Phone on file.' : 'No phone number available.'}` },
      intentScore: { score: heuristicIntent, rationale: `Lead is in "${lead.stage}" stage. ${lead.lastContactDate ? `Last contacted on ${new Date(lead.lastContactDate).toLocaleDateString()}.` : 'No contact history yet.'}` },
      strategicScore: { score: heuristicStrategic, rationale: `${lead.country ? `Located in ${lead.country}` : 'Location unknown'}, operating in ${inferredIndustry}. ${lead.revenueEstimate ? `Revenue: ${lead.revenueEstimate}.` : 'No revenue data.'} ${hasTechStack ? `Tech stack on file.` : 'No tech stack data.'}` },
    };
    const heuristicScoring = {
      overallScore: compositeScore({
        firmographicScore: heuristicFirmographic,
        intentScore: heuristicIntent,
        reachabilityScore: heuristicReachability,
        strategicScore: heuristicStrategic,
        dataCompleteness: refreshDerivedScores(lead as unknown as Record<string, unknown>).dataCompleteness,
      }),
      tier: '' as string,
      confidence: 0.55,
      dimensions: heuristicDimensions,
      signals: {
        positive: [
          `${inferredIndustry} sector is a strong ICP match`,
          ...(hasWebsite ? [`${lead.companyName} has a web presence`] : []),
          ...(lead.stage !== 'new' ? ['Lead has been enriched with additional data'] : []),
        ].filter(Boolean),
        negative: [
          ...(!hasContact ? ['No key contact identified'] : []),
          ...(!hasEmail ? ['No email address on file'] : []),
          ...(!lead.phoneMain ? ['No phone number available'] : []),
        ],
        missing: [
          ...(!hasTechStack ? ['Tech stack data'] : []),
          ...(!lead.revenueEstimate ? ['Revenue information'] : []),
          ...(!lead.keyContactEmail ? ['Decision-maker email'] : []),
        ],
      },
      recommendedActions: [
        `Research ${lead.companyName}'s recent news and trigger events`,
        `Identify the key decision-maker in ${inferredIndustry}${lead.keyContactName ? ` (currently: ${lead.keyContactName})` : ''}`,
        `Send personalized outreach referencing their ${inferredIndustry} context`,
      ],
      riskFactors: [
        'Limited firmographic data — some scores are inferred',
        ...(lead.stage === 'new' ? ['New lead — no engagement history'] : []),
        ...(!hasEmail ? ['No verified contact channel'] : []),
      ],
      nextBestChannel: hasEmail ? 'email' : lead.linkedinUrl ? 'linkedin' : 'email',
      outreachAngle: `Reference ${lead.companyName}'s position in ${inferredIndustry} and offer a quick discovery call.`,
    };
    heuristicScoring.tier = getTierForScore(heuristicScoring.overallScore);

    // Try LLM enhancement — on the CANONICAL taxonomy
    let scoring = heuristicScoring;

    try {
      const leadSnapshot = {
        company: { name: lead.companyName, industry: inferredIndustry, website: lead.website, location: { city: lead.city, country: lead.country }, employeeCount: lead.employeeCount, revenueEstimate: lead.revenueEstimate, techStack: lead.techStack },
        contact: { name: lead.keyContactName, title: lead.keyContactTitle, email: lead.keyContactEmail },
        currentStage: lead.stage, currentScore: lead.leadScore, currentTier: lead.leadTier,
        outreachHistory: lead.outreach?.map(o => ({ channel: o.channel, status: o.status, when: o.createdAt })),
      };

      const llmScoring = await callLLMForJSON<{
        firmographicScore?: number; intentScore?: number; reachabilityScore?: number; strategicScore?: number;
        confidence?: number;
        signals?: { positive: string[]; negative: string[]; missing: string[] };
        recommendedActions?: string[]; riskFactors?: string[];
        nextBestChannel?: string; outreachAngle?: string;
      }>(
        `You are a senior B2B lead qualification expert. Score this lead across the 4 dimensions on a 0-100 scale based STRICTLY on the data available. Do not inflate — a lead with weak signals scores low. Return ONLY valid JSON.`,
        `LEAD SNAPSHOT:\n${JSON.stringify(leadSnapshot, null, 2)}\n\nReturn JSON with: firmographicScore, intentScore, reachabilityScore, strategicScore (each 0-100), confidence (0-1), signals {positive[],negative[],missing[]}, recommendedActions[], riskFactors[], nextBestChannel, outreachAngle.`,
        { temperature: 0.3, maxTokens: 3000, model: MODEL_PRIMARY, thinkingBudget: 'standard' }
      );

      if (llmScoring && (llmScoring.firmographicScore != null || llmScoring.intentScore != null || llmScoring.reachabilityScore != null || llmScoring.strategicScore != null)) {
        // Map LLM canonical dims onto the heuristic shape (keep rationales)
        const llmDims = {
          firmographicScore: { score: clampScore(llmScoring.firmographicScore ?? heuristicFirmographic), rationale: `LLM-scored firmographic profile of ${lead.companyName}.` },
          intentScore: { score: clampScore(llmScoring.intentScore ?? heuristicIntent), rationale: `LLM-scored intent from stage "${lead.stage}" and outreach history.` },
          reachabilityScore: { score: clampScore(llmScoring.reachabilityScore ?? heuristicReachability), rationale: `LLM-scored reachability from available contact channels.` },
          strategicScore: { score: clampScore(llmScoring.strategicScore ?? heuristicStrategic), rationale: `LLM-scored strategic value in ${inferredIndustry}.` },
        };
        scoring = {
          ...heuristicScoring,
          dimensions: llmDims,
          confidence: llmScoring.confidence || heuristicScoring.confidence,
          signals: llmScoring.signals?.positive?.length ? llmScoring.signals : heuristicScoring.signals,
          recommendedActions: llmScoring.recommendedActions?.length ? llmScoring.recommendedActions : heuristicScoring.recommendedActions,
          riskFactors: llmScoring.riskFactors?.length ? llmScoring.riskFactors : heuristicScoring.riskFactors,
          nextBestChannel: llmScoring.nextBestChannel || heuristicScoring.nextBestChannel,
          outreachAngle: llmScoring.outreachAngle || heuristicScoring.outreachAngle,
        };
      }
    } catch (llmErr) {
      console.warn('[orchestrator] AI scoring LLM failed, using heuristics:', llmErr);
    }

    // ── MONOTONIC MERGE + CANONICAL COMPOSITE ─────────────────────────
    // A rescoring pass may RAISE a dimension (new positive evidence) but
    // never LOWER one — the LLM sees "Unknown" for unfilled fields and
    // previously destroyed researched scores (observed live: a super_hot
    // 90/100 lead dropped to 64 in one pipeline run). The composite score
    // and tier are always recomputed deterministically from the merged
    // dimensions — never taken from the LLM verbatim.
    const fieldsUpdated: string[] = [];
    const merged = mergeDimensionScores(
      {
        firmographicScore: lead.firmographicScore,
        intentScore: lead.intentScore,
        reachabilityScore: lead.reachabilityScore,
        strategicScore: lead.strategicScore,
      },
      {
        firmographicScore: scoring.dimensions.firmographicScore.score,
        intentScore: scoring.dimensions.intentScore.score,
        reachabilityScore: scoring.dimensions.reachabilityScore.score,
        strategicScore: scoring.dimensions.strategicScore.score,
      },
    );
    const dataCompleteness = refreshDerivedScores(lead as unknown as Record<string, unknown>).dataCompleteness;
    const leadScore = compositeScore({ ...merged, dataCompleteness });
    const leadTier = getTierForScore(leadScore);

    // Report the MERGED (persisted) numbers back to callers
    scoring = {
      ...scoring,
      overallScore: leadScore,
      tier: leadTier,
      dimensions: {
        firmographicScore: { ...scoring.dimensions.firmographicScore, score: merged.firmographicScore },
        intentScore: { ...scoring.dimensions.intentScore, score: merged.intentScore },
        reachabilityScore: { ...scoring.dimensions.reachabilityScore, score: merged.reachabilityScore },
        strategicScore: { ...scoring.dimensions.strategicScore, score: merged.strategicScore },
      },
    };

    await db.lead.update({
      where: { id: leadId },
      data: {
        leadScore,
        leadTier,
        firmographicScore: merged.firmographicScore,
        intentScore: merged.intentScore,
        reachabilityScore: merged.reachabilityScore,
        strategicScore: merged.strategicScore,
        dataCompleteness,
        stage: lead.stage === 'new' ? 'enriched' : lead.stage,
      },
    });
    fieldsUpdated.push('leadScore', 'leadTier', 'firmographicScore', 'intentScore', 'reachabilityScore', 'strategicScore', 'dataCompleteness');

    // Cache
    cacheCapabilityResult(leadId, 'ai_score', scoring, { leadScore: lead.leadScore, stage: lead.stage });

    return { capability: 'ai_score', status: 'completed', result: scoring, durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY, fieldsUpdated };
  } catch (err) {
    console.error('[orchestrator] AI scoring failed:', err);
    return { capability: 'ai_score', status: 'failed', result: null, durationMs: Date.now() - start };
  }
}

/**
 * 4. Next Action Advisor
 */
export async function processNextAction(leadId: string): Promise<EnrichmentStepResult> {
  const start = Date.now();

  try {
    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) return { capability: 'next_action', status: 'failed', result: null, durationMs: Date.now() - start };

    const inferredIndustry = lead.industry || inferIndustryFromName(lead.companyName || '');

    // Rich heuristic action
    const heuristicAction = buildRichNextAction(lead, inferredIndustry);

    // Try LLM
    let result = heuristicAction;

    try {
      const llmResult = await callLLMForJSON<{
        action?: string; channel?: string; timing?: string; message?: string;
        rationale?: string; priority?: string; expectedOutcome?: string; fallbackAction?: string;
      }>(
        `You are a senior B2B sales cadence expert. Given a lead's full context, recommend the single best next action. Be specific and actionable. Return ONLY valid JSON.`,
        `COMPANY: ${lead.companyName}
INDUSTRY: ${inferredIndustry}
EMPLOYEES: ${lead.employeeCount || 'Unknown'}
KEY CONTACT: ${lead.keyContactName || 'Unknown'}${lead.keyContactTitle ? ` (${lead.keyContactTitle})` : ''}
SCORE: ${lead.leadScore}/100 | TIER: ${lead.leadTier} | STAGE: ${lead.stage}
FIRM: ${lead.firmographicScore}/100 | INTENT: ${lead.intentScore}/100 | REACH: ${lead.reachabilityScore}/100 | STRATEGIC: ${lead.strategicScore}/100

Return JSON: { "action": "specific action for ${lead.companyName}", "channel": "email|linkedin|phone|sms", "timing": "today|this-week|next-week", "message": "2-3 sentence personalized message mentioning ${lead.companyName}", "rationale": "why this is the right move NOW", "priority": "critical|high|medium|low", "expectedOutcome": "what happens if this succeeds", "fallbackAction": "alternative if primary fails" }`,
        { temperature: 0.4, maxTokens: 1500, model: MODEL_PRIMARY, thinkingBudget: 'standard' }
      );

      if (llmResult && llmResult.action && !['Follow up', 'Follow up via email'].includes(llmResult.action)) {
        result = llmResult;
      }
    } catch (llmErr) {
      console.warn('[orchestrator] Next action LLM failed, using heuristics:', llmErr);
    }

    // Persist to notes
    try {
      const actionNote = [
        `Recommended: ${result.action}`,
        `Channel: ${result.channel} | Timing: ${result.timing}`,
        `Priority: ${result.priority}`,
        `Message: ${result.message}`,
        `Rationale: ${result.rationale}`,
      ].join('\n');
      const existing = (lead.notes as string) || '';
      const block = `\n\n[AI Next Action — ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}]\n${actionNote}`;
      await db.lead.update({ where: { id: leadId }, data: { notes: (existing + block).trim() } });
    } catch { /* persist failed */ }

    cacheCapabilityResult(leadId, 'next_action', result, { leadScore: lead.leadScore, stage: lead.stage });

    return { capability: 'next_action', status: 'completed', result, durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY };
  } catch (err) {
    console.error('[orchestrator] Next action failed:', err);
    return { capability: 'next_action', status: 'failed', result: null, durationMs: Date.now() - start };
  }
}

/**
 * 5. Conversion Predictor
 */
export async function processConversionPrediction(leadId: string): Promise<EnrichmentStepResult> {
  const start = Date.now();

  try {
    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) return { capability: 'predict_conversion', status: 'failed', result: null, durationMs: Date.now() - start };

    const cached = getCapabilityResult(leadId, 'predict_conversion', { leadScore: lead.leadScore, stage: lead.stage });
    if (cached) return { capability: 'predict_conversion', status: 'cached', result: cached, durationMs: Date.now() - start, cached: true };

    const inferredIndustry = lead.industry || inferIndustryFromName(lead.companyName || '');
    const isLargeCompany = /201-500|501-1000|1001-5000|5000+/.test(lead.employeeCount || '');

    // Heuristic conversion prediction
    let prob = 0.10;
    const stageMultiplier: Record<string, number> = { new: 0.08, enriched: 0.12, qualified: 0.20, contacted: 0.28, engaged: 0.42, negotiating: 0.62, closed_won: 0.95, nurture: 0.05 };
    prob += (stageMultiplier[lead.stage] || 0.15) * 0.4;
    if (isLargeCompany) prob += 0.05;
    if (lead.keyContactEmail) prob += 0.05;
    if (lead.keyContactName) prob += 0.03;
    if (['Technology', 'Finance', 'Healthcare'].some(i => inferredIndustry.includes(i))) prob += 0.05;
    prob = Math.min(0.85, Math.max(0.05, prob));

    const dealConfig = INDUSTRY_DEAL_SIZES[inferredIndustry] || INDUSTRY_DEAL_SIZES['Business Services'];
    const baseDeal = isLargeCompany ? dealConfig.range[1] * 0.3 : dealConfig.base;

    const heuristicPrediction = {
      conversionProbability: Math.round(prob * 100) / 100,
      estimatedDealSize: Math.round(baseDeal),
      estimatedCloseDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      confidenceLevel: Math.round((0.35 + prob * 0.5) * 100) / 100,
      keyFactors: [
        { factor: 'Pipeline stage', impact: prob > 0.2 ? 'positive' as const : 'neutral' as const, weight: 0.30, description: `Lead in "${lead.stage}" stage` },
        { factor: 'Industry fit', impact: 'positive' as const, weight: 0.25, description: `${inferredIndustry} sector shows strong demand` },
        { factor: 'Contact availability', impact: lead.keyContactName ? 'positive' as const : 'negative' as const, weight: 0.20, description: lead.keyContactName ? `Contact: ${lead.keyContactName}` : 'No contact identified' },
      ],
      riskFactors: [
        'Limited engagement history',
        ...(lead.keyContactEmail ? [] : ['No verified email for outreach']),
      ],
    };

    // Try LLM
    let prediction = heuristicPrediction;

    try {
      const llmResult = await callLLMForJSON<{
        conversionProbability?: number; estimatedDealSize?: number;
        estimatedCloseDate?: string; confidenceLevel?: number;
        keyFactors?: Array<{ factor: string; impact: string; weight: number; description: string }>;
        riskFactors?: string[];
      }>(
        `You are an expert B2B sales forecasting model. Predict conversion probability and deal size. Return ONLY valid JSON.`,
        `LEAD: ${lead.companyName} | Industry: ${inferredIndustry} | Employees: ${lead.employeeCount || 'Unknown'} | Revenue: ${lead.revenueEstimate || 'Unknown'} | Score: ${lead.leadScore}/100 | Stage: ${lead.stage} | Contact: ${lead.keyContactName || 'Unknown'} | Email: ${lead.keyContactEmail || 'None'} | Website: ${lead.website || 'None'}

Return: { "conversionProbability": 0.0-1.0, "estimatedDealSize": number, "estimatedCloseDate": "YYYY-MM-DD", "confidenceLevel": 0.0-1.0, "keyFactors": [{"factor":"string","impact":"positive|negative|neutral","weight":0.0-1.0,"description":"string"}], "riskFactors": ["string"] }`,
        { temperature: 0.3, maxTokens: 2000, model: MODEL_PRIMARY, thinkingBudget: 'standard' }
      );

      if (llmResult && typeof llmResult.conversionProbability === 'number' && llmResult.conversionProbability > 0) {
        prediction = {
          conversionProbability: Math.min(0.95, Math.max(0.02, llmResult.conversionProbability)),
          estimatedDealSize: Math.max(1000, llmResult.estimatedDealSize || heuristicPrediction.estimatedDealSize),
          estimatedCloseDate: llmResult.estimatedCloseDate || heuristicPrediction.estimatedCloseDate,
          confidenceLevel: Math.min(0.95, Math.max(0.15, llmResult.confidenceLevel || heuristicPrediction.confidenceLevel)),
          keyFactors: Array.isArray(llmResult.keyFactors) && llmResult.keyFactors.length > 0
            ? llmResult.keyFactors.slice(0, 6).map((f: any) => ({
                factor: String(f.factor || 'Unknown'),
                impact: (['positive', 'negative', 'neutral'].includes(f.impact) ? f.impact : 'neutral') as 'positive' | 'negative' | 'neutral',
                weight: Math.min(1, Math.max(0, Number(f.weight) || 0.5)),
                description: String(f.description || ''),
              }))
            : heuristicPrediction.keyFactors,
          riskFactors: Array.isArray(llmResult.riskFactors) && llmResult.riskFactors.length > 0
            ? llmResult.riskFactors.map(String) : heuristicPrediction.riskFactors,
        };
      }
    } catch (llmErr) {
      console.warn('[orchestrator] Conversion prediction LLM failed:', llmErr);
    }

    // NOTE: predictions are ANALYSIS OUTPUTS, not evidence. They are
    // returned (and cached) for display — they must never be written into
    // the lead's dimension scores. The old code set strategicScore to an
    // arbitrary constant derived from a GUESSED deal size (e.g. dealSize
    // >= 100000 → strategicScore 80), fabricating a qualification score.

    cacheCapabilityResult(leadId, 'predict_conversion', prediction, { leadScore: lead.leadScore, stage: lead.stage });

    return { capability: 'predict_conversion', status: 'completed', result: prediction, durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY };
  } catch (err) {
    console.error('[orchestrator] Conversion prediction failed:', err);
    return { capability: 'predict_conversion', status: 'failed', result: null, durationMs: Date.now() - start };
  }
}

/**
 * 6. Deal Size Predictor
 */
export async function processDealSize(leadId: string): Promise<EnrichmentStepResult> {
  const start = Date.now();

  try {
    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) return { capability: 'predict_deal', status: 'failed', result: null, durationMs: Date.now() - start };

    const inferredIndustry = lead.industry || inferIndustryFromName(lead.companyName || '');
    const isLargeCompany = /201-500|501-1000|1001-5000|5000+/.test(lead.employeeCount || '');

    const dealConfig = INDUSTRY_DEAL_SIZES[inferredIndustry] || INDUSTRY_DEAL_SIZES['Business Services'];
    let baseDeal = isLargeCompany ? dealConfig.range[1] * 0.3 : dealConfig.base;

    // Try LLM
    let dealSize = Math.round(baseDeal);
    let reasoning = `Based on ${lead.employeeCount || 'unknown'} employees in ${inferredIndustry}`;

    try {
      const llmResult = await callLLMForJSON<{ estimatedDealSize: number; reasoning: string }>(
        `You are a B2B deal sizing expert. Estimate the likely deal size. Return ONLY a JSON object.`,
        `COMPANY: ${lead.companyName} | Industry: ${inferredIndustry} | Employees: ${lead.employeeCount || 'Unknown'} | Revenue: ${lead.revenueEstimate || 'Unknown'} | Stage: ${lead.stage} | Score: ${lead.leadScore}/100`,
        { temperature: 0.3, maxTokens: 500, model: MODEL_PRIMARY, thinkingBudget: 'quick' }
      );

      if (llmResult && typeof llmResult.estimatedDealSize === 'number' && llmResult.estimatedDealSize > 0) {
        dealSize = Math.round(llmResult.estimatedDealSize);
        reasoning = llmResult.reasoning || reasoning;
      }
    } catch { /* use heuristic */ }

    const result = { dealSize, reasoning, industry: inferredIndustry, dealRange: dealConfig.range };

    // Analysis output only — a guessed deal size is not evidence for a
    // qualification dimension (previously wrote strategicScore 80/65/50/35
    // constants straight from the deal-size bucket).

    return { capability: 'predict_deal', status: 'completed', result, durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY };
  } catch (err) {
    console.error('[orchestrator] Deal size prediction failed:', err);
    return { capability: 'predict_deal', status: 'failed', result: null, durationMs: Date.now() - start };
  }
}

/**
 * 7. Behavioral Profile
 */
export async function processBehavioralProfile(leadId: string): Promise<EnrichmentStepResult> {
  const start = Date.now();

  try {
    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) return { capability: 'behavioral_profile', status: 'failed', result: null, durationMs: Date.now() - start };

    const inferredIndustry = lead.industry || inferIndustryFromName(lead.companyName || '');

    // Build contextual profile from lead data (always produces results)
    const stageEngagement: Record<string, string> = {
      new: 'cold', enriched: 'cold', qualified: 'moderately_engaged',
      contacted: 'moderately_engaged', engaged: 'engaged', negotiating: 'highly_engaged',
      closed_won: 'highly_engaged', closed_lost: 'cold', nurture: 'dormant',
    };

    const industryInterests: Record<string, string[]> = {
      'Technology': ['Sales Automation', 'Lead Qualification', 'Pipeline Analytics', 'CRM Integration'],
      'Finance': ['Compliance', 'Risk Assessment', 'Client Acquisition', 'Regulatory Reporting'],
      'Healthcare': ['Patient Acquisition', 'Compliance', 'Multi-stakeholder Sales', 'Data Security'],
      'Manufacturing': ['Supply Chain Optimization', 'B2B Partnerships', 'Operational Efficiency', 'Quality Assurance'],
      'Retail & E-Commerce': ['Customer Acquisition Cost', 'Conversion Optimization', 'Omnichannel Sales', 'Data Analytics'],
      'Business Services': ['Client Acquisition', 'Service Delivery', 'Scalability', 'Pipeline Management'],
    };

    const stageTrend: Record<string, string> = {
      new: 'none', enriched: 'increasing', qualified: 'increasing',
      contacted: 'stable', engaged: 'increasing', negotiating: 'increasing',
      closed_won: 'stable', nurture: 'decreasing',
    };

    const engagementLevel = stageEngagement[lead.stage] || 'cold';

    // Build timeline from lead dates
    const timeline: Array<{ timestamp: string; eventType: string; summary: string }> = [];
    if (lead.createdAt) timeline.push({ timestamp: new Date(lead.createdAt).toISOString(), eventType: 'discovery', summary: `Lead discovered — ${lead.companyName} added to pipeline` });
    if (lead.enrichedAt) timeline.push({ timestamp: new Date(lead.enrichedAt).toISOString(), eventType: 'enrichment', summary: 'Lead enriched with additional data' });

    const profile = {
      leadId,
      totalEvents: Math.max(timeline.length, 2), // At least 2 events (discovery + current stage)
      recentActivity: stageTrend[lead.stage] || 'none',
      engagementLevel,
      topInterests: industryInterests[inferredIndustry] || ['Sales Pipeline Optimization', 'Lead Generation', 'Business Development'],
      preferredChannels: lead.keyContactEmail ? ['email'] : lead.linkedinUrl ? ['linkedin'] : ['email', 'linkedin'],
      bestContactTime: 'Tuesday 9:00 AM (recommended)',
      activityTimeline: timeline,
    };

    // Try LLM enhancement for interests
    try {
      const llmInterests = await callLLMForJSON<string[]>(
        `You are a B2B sales intelligence analyst. Identify top interests for this company based on industry context. Return ONLY a JSON array of 3-5 interest strings.`,
        `COMPANY: ${lead.companyName} | INDUSTRY: ${inferredIndustry} | EMPLOYEES: ${lead.employeeCount || 'Unknown'} | STAGE: ${lead.stage}`,
        { temperature: 0.3, maxTokens: 300, model: MODEL_PRIMARY, thinkingBudget: 'quick' }
      );
      if (Array.isArray(llmInterests) && llmInterests.length > 0) {
        profile.topInterests = llmInterests.slice(0, 5);
      }
    } catch { /* keep heuristic interests */ }

    // Analysis output only — an engagement-level heuristic mapped to a
    // number (highly_engaged → 85) is not measured intent evidence and is
    // never written to intentScore.

    cacheCapabilityResult(leadId, 'behavioral_profile', profile, { leadScore: lead.leadScore, stage: lead.stage });

    return { capability: 'behavioral_profile', status: 'completed', result: profile, durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY };
  } catch (err) {
    console.error('[orchestrator] Behavioral profile failed:', err);
    return { capability: 'behavioral_profile', status: 'failed', result: null, durationMs: Date.now() - start };
  }
}

/**
 * 8. Intelligence Alerts
 */
export async function processAlerts(leadId: string): Promise<EnrichmentStepResult> {
  const start = Date.now();

  try {
    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) return { capability: 'generate_alerts', status: 'failed', result: [], durationMs: Date.now() - start };

    const inferredIndustry = lead.industry || inferIndustryFromName(lead.companyName || '');

    // Always generate meaningful alerts from data analysis
    const alerts: Array<{
      id: string; alertType: string; severity: string;
      title: string; description: string; actionRequired: string;
    }> = [];

    // Data quality alerts
    const missingFields = [
      !lead.industry && 'Industry',
      !lead.keyContactName && 'Key Contact',
      !lead.keyContactEmail && 'Contact Email',
      !lead.employeeCount && 'Employee Count',
      !lead.revenueEstimate && 'Revenue Estimate',
      !lead.techStack && 'Tech Stack',
    ].filter(Boolean) as string[];

    if (missingFields.length >= 3) {
      alerts.push({
        id: `alert_${Date.now()}_1`,
        alertType: 'at_risk_deal',
        severity: 'medium',
        title: 'Low Data Completeness',
        description: `${missingFields.length} key fields are missing: ${missingFields.join(', ')}. This limits scoring accuracy and outreach personalization.`,
        actionRequired: `Run Web Data Enrichment to fill gaps. Priority: ${missingFields.slice(0, 3).join(', ')}.`,
      });
    }

    if (!lead.keyContactName && !lead.keyContactEmail) {
      alerts.push({
        id: `alert_${Date.now()}_2`,
        alertType: 'at_risk_deal',
        severity: 'high',
        title: 'No Contact Identified',
        description: `${lead.companyName} has no key contact. Outreach cannot proceed until a decision-maker is identified.`,
        actionRequired: 'Run Web Data Enrichment or identify contact via LinkedIn before attempting outreach.',
      });
    }

    // Fresh lead alert
    if (lead.stage === 'new' || lead.stage === 'enriched') {
      alerts.push({
        id: `alert_${Date.now()}_3`,
        alertType: 're_engagement_opportunity',
        severity: 'medium',
        title: 'Fresh Lead — Time to Engage',
        description: `${lead.companyName} is in "${lead.stage}" stage. Early engagement increases conversion probability by 3x.`,
        actionRequired: 'Initiate outreach within 24 hours. Send a personalized discovery email referencing their industry context.',
      });
    }

    // Industry opportunity
    const highValueIndustries = ['Technology', 'Finance', 'Healthcare', 'SaaS', 'AI'];
    if (highValueIndustries.some(i => inferredIndustry.includes(i))) {
      alerts.push({
        id: `alert_${Date.now()}_4`,
        alertType: 'high_intent_signal',
        severity: 'medium',
        title: 'High-Value Industry Match',
        description: `${inferredIndustry} companies show above-average demand for sales automation tools. ${lead.companyName} represents a strong ICP fit.`,
        actionRequired: 'Prioritize this lead for personalized outreach. Reference industry-specific ROI data and case studies.',
      });
    }

    // Score-based alerts
    if (lead.leadScore >= 70) {
      alerts.push({
        id: `alert_${Date.now()}_5`,
        alertType: 'high_intent_signal',
        severity: 'high',
        title: 'High-Scoring Lead',
        description: `${lead.companyName} scores ${lead.leadScore}/100 — this is a hot lead that should be contacted promptly.`,
        actionRequired: 'Escalate to sales team for immediate outreach. Prepare personalized value proposition.',
      });
    }

    // Competitive timing
    alerts.push({
      id: `alert_${Date.now()}_6`,
      alertType: 're_engagement_opportunity',
      severity: 'low',
      title: 'Competitive Window',
      description: `Early engagement with ${lead.companyName} could establish vendor relationship before competitors. The ${inferredIndustry} sector is seeing increased adoption of AI tools.`,
      actionRequired: 'Include competitive differentiation in outreach messaging. Emphasize speed-to-value.',
    });

    // Persist to notes
    try {
      if (alerts.length > 0) {
        const alertNote = alerts.slice(0, 5).map(a => `[${a.severity.toUpperCase()}] ${a.title}: ${a.description} → ${a.actionRequired}`).join('\n');
        const existing = (lead.notes as string) || '';
        const block = `\n\n[AI Intelligence Alerts — ${new Date().toLocaleDateString()}]\n${alertNote}`;
        await db.lead.update({ where: { id: leadId }, data: { notes: (existing + block).trim() } });
      }
    } catch { /* persist failed */ }

    return { capability: 'generate_alerts', status: 'completed', result: alerts, durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY };
  } catch (err) {
    console.error('[orchestrator] Alerts generation failed:', err);
    return { capability: 'generate_alerts', status: 'failed', result: [], durationMs: Date.now() - start };
  }
}

/**
 * 9. Deep Company Research
 */
export async function processCompanyResearch(leadId: string): Promise<EnrichmentStepResult> {
  const start = Date.now();

  try {
    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) return { capability: 'research_company', status: 'failed', result: null, durationMs: Date.now() - start };

    // Gather web data for research
    let webData = '';
    try {
      const zai = await (await import('z-ai-web-dev-sdk')).default.create();
      const searchResults = await zai.functions.invoke('web_search', {
        query: `${lead.companyName} ${lead.industry || ''} company research news`,
        num: 5,
      });
      if (Array.isArray(searchResults) && searchResults.length > 0) {
        webData = searchResults
          .slice(0, 4)
          .map((r: { name?: string; snippet?: string }) => `${r.name || ''}: ${r.snippet || ''}`)
          .join('\n');
      }
    } catch { /* web search unavailable */ }

    // Generate company intelligence
    const intelligence = await generateCompanyIntelligence(leadId, webData);

    // Convert to markdown report for display
    const report = intelligenceToMarkdown(intelligence, lead.companyName || 'Unknown');

    // Persist
    try {
      const existing = (lead.notes as string) || '';
      const block = `\n\n[AI Deep Company Research — ${new Date().toLocaleDateString()}]\n${report.slice(0, 1500)}`;
      await db.lead.update({ where: { id: leadId }, data: { notes: (existing + block).trim() } });
    } catch { /* persist failed */ }

    return { capability: 'research_company', status: 'completed', result: report, durationMs: Date.now() - start, modelUsed: MODEL_PRIMARY };
  } catch (err) {
    console.error('[orchestrator] Company research failed:', err);
    return { capability: 'research_company', status: 'failed', result: null, durationMs: Date.now() - start };
  }
}

// ============================================================
// Full Pipeline Orchestrator
// ============================================================

/**
 * Run the complete enrichment pipeline for a lead.
 * Executes all 9 capabilities in optimal order.
 */
export async function runFullPipeline(leadId: string, capabilities?: EnrichmentCapability[]): Promise<EnrichmentOrchestrationResult> {
  const pipelineStart = Date.now();
  const steps: EnrichmentStepResult[] = [];
  const allFieldsEnriched: string[] = [];

  // Determine which capabilities to run
  const toRun = capabilities || PIPELINE_ORDER;

  // Invalidate cache for this lead to get fresh results
  invalidateLeadCache(leadId);

  for (const capability of toRun) {
    let stepResult: EnrichmentStepResult;

    switch (capability) {
      case 'bant': stepResult = await processBANT(leadId); break;
      case 'web_enrich': stepResult = await processWebEnrich(leadId); break;
      case 'ai_score': stepResult = await processAIScoring(leadId); break;
      case 'next_action': stepResult = await processNextAction(leadId); break;
      case 'predict_conversion': stepResult = await processConversionPrediction(leadId); break;
      case 'predict_deal': stepResult = await processDealSize(leadId); break;
      case 'behavioral_profile': stepResult = await processBehavioralProfile(leadId); break;
      case 'generate_alerts': stepResult = await processAlerts(leadId); break;
      case 'research_company': stepResult = await processCompanyResearch(leadId); break;
      default: continue;
    }

    steps.push(stepResult);
    if (stepResult.fieldsUpdated) allFieldsEnriched.push(...stepResult.fieldsUpdated);

    // Small delay between capabilities for rate limit compliance
    if (stepResult.status === 'completed') {
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  // Get the fully updated lead
  let updatedLead = await db.lead.findUnique({ where: { id: leadId } });

  // ── Final deterministic consistency pass ──────────────────────────
  // Every step above persists through guarded paths, but multiple steps
  // in one run can leave the derived columns (dataCompleteness /
  // leadScore / leadTier) stale relative to the final field state. One
  // canonical recompute at the end guarantees the persisted scores
  // always match the persisted data — no matter which steps ran.
  if (updatedLead) {
    const finalLead = updatedLead as unknown as Record<string, unknown>;
    const derived = refreshDerivedScores(finalLead);
    const expectedScore = compositeScore({
      firmographicScore: clampScore(finalLead.firmographicScore),
      intentScore: clampScore(finalLead.intentScore),
      reachabilityScore: clampScore(finalLead.reachabilityScore),
      strategicScore: clampScore(finalLead.strategicScore),
      dataCompleteness: derived.dataCompleteness,
    });
    if (
      (updatedLead.leadScore ?? null) !== expectedScore ||
      (updatedLead.leadTier ?? null) !== derived.leadTier ||
      (updatedLead.dataCompleteness ?? null) !== derived.dataCompleteness
    ) {
      updatedLead = await db.lead.update({
        where: { id: leadId },
        data: {
          dataCompleteness: derived.dataCompleteness,
          leadScore: derived.leadScore,
          leadTier: derived.leadTier,
        },
      });
    }
  }

  const completedCount = steps.filter(s => s.status === 'completed' || s.status === 'cached').length;
  const overallStatus: EnrichmentOrchestrationResult['overallStatus'] =
    completedCount === steps.length ? 'success' :
    completedCount > 0 ? 'partial' : 'failed';

  return {
    leadId,
    steps,
    totalDurationMs: Date.now() - pipelineStart,
    fieldsEnriched: [...new Set(allFieldsEnriched)],
    overallStatus,
    updatedLead: updatedLead ? JSON.parse(JSON.stringify(updatedLead)) : {},
  };
}

// ============================================================
// Helper functions
// ============================================================

function buildRichBANT(lead: Record<string, any>, industry: string) {
  const companyName = lead.companyName || 'Unknown';
  // Company-size signal for the heuristic fallback (was referenced but never
  // defined — a ReferenceError that crashed every orchestrator BANT run).
  const isLargeCompany = /201-500|501-1000|1001-5000|5000\+/.test(String(lead.employeeCount || ''));

  const highNeedIndustries = ['Technology', 'Finance', 'Healthcare', 'Retail & E-Commerce', 'Manufacturing'];
  const needLevel = highNeedIndustries.includes(industry) ? 'high' : 'medium';

  const painPoints: Record<string, string> = {
    'Technology': 'Scaling sales operations and automating lead qualification',
    'Finance': 'Compliance-driven lead tracking and secure client acquisition',
    'Healthcare': 'Managing complex B2B sales cycles with multiple stakeholders',
    'Retail & E-Commerce': 'Optimizing customer acquisition costs and improving conversion rates',
    'Manufacturing': 'Streamlining supply chain partner discovery and qualification',
  };

  return {
    bant: {
      budget: {
        level: isLargeCompany ? 'medium' : 'low',
        evidence: isLargeCompany
          ? `${companyName} appears to be a mid-to-large organization with moderate procurement budgets for enterprise tools.`
          : `${companyName} appears to be an SMB — budgets may be limited but decisions are faster.`,
        confidence: 0.60,
        estimatedBudget: isLargeCompany ? '$50K-$200K annually' : '$10K-$50K annually',
      },
      authority: {
        level: isLargeCompany ? 'influencer' : 'decision-maker',
        evidence: isLargeCompany
          ? `Larger organizations have multi-stakeholder decision processes. Target VP+ level for influence.`
          : `SMBs often have direct decision-makers. CEO/Owner likely has purchasing authority.`,
        confidence: 0.55,
        approachStrategy: isLargeCompany ? 'Multi-thread outreach: engage VP Sales + CRO simultaneously' : 'Direct outreach to CEO/Founder with clear value proposition',
      },
      need: {
        level: needLevel,
        evidence: `${industry} companies have ${needLevel === 'high' ? 'strong' : 'moderate'} needs for lead generation and sales automation.`,
        confidence: 0.65,
        painPoint: painPoints[industry] || 'Improving efficiency in prospect discovery and qualification',
        urgency: needLevel === 'high' ? 'Active market demand — competitors are investing in AI tools' : 'Growing awareness — nurturing recommended',
      },
      timeline: {
        level: needLevel === 'high' ? 'quarter' : 'exploratory',
        evidence: needLevel === 'high'
          ? `${industry} companies often have active procurement cycles and quarterly budget planning.`
          : `May be in early exploration phase — nurture with value-driven content.`,
        confidence: 0.50,
        triggerEvent: needLevel === 'high' ? 'Quarterly budget review or competitive pressure from AI-adopting peers' : 'Industry conference or peer recommendation',
      },
    },
    // NOTE: the heuristic deliberately does NOT invent data fields
    // (employeeCount/revenueEstimate/techStack guesses from the company
    // NAME are fabrication — they pollute the lead and block real
    // enrichment, because a guessed value makes the field "non-empty").
    // Heuristic BANT levels are reasoning, not data; LLM-inferred fields
    // (whitelisted) remain the only path that fills columns.
    inferredFields: {},
    talkingPoints: [
      `Reference ${companyName}'s position in the ${industry} sector and how peers are optimizing their sales pipeline`,
      `Highlight how automated lead qualification can reduce their cost-per-acquisition by 30-50%`,
      `Share a relevant ${industry} case study showing measurable ROI within 90 days`,
      `Ask about their current sales tech stack and where they see the biggest gaps`,
      `Mention the competitive advantage of AI-driven pipeline management in ${industry}`,
    ],
    suggestedApproach: `Start with a value-driven discovery call focused on ${companyName}'s specific ${industry} challenges. Lead with industry benchmarks and peer comparisons to establish credibility. ${isLargeCompany ? 'Navigate the multi-stakeholder process by identifying all decision-makers early.' : 'Engage the decision-maker directly with quick-win messaging.'}`,
    riskFactors: [
      `Limited firmographic data available — some inferences are based on industry heuristics`,
      `${lead.country ? lead.country + '-based' : 'International'} company may have different procurement norms`,
      ...(lead.keyContactEmail ? [] : ['Without verified contact details, outreach may face deliverability challenges']),
    ],
    opportunitySignals: [
      `${industry} sector has high demand for sales automation solutions`,
      lead.website ? `Company has a web presence (${lead.website}) — likely digitally engaged` : `Potential first-mover advantage if competitors aren't using AI tools`,
      `Early engagement could establish long-term vendor relationship before competitors`,
    ],
  };
}

function buildInferredFields(lead: Record<string, any>, industry: string): Record<string, unknown> {
  // Retained for callers that explicitly want NAME-BASED estimates for
  // display purposes. NEVER persisted: guessed values make fields
  // "non-empty" and block real web enrichment.
  const fields: Record<string, unknown> = {};
  if (!lead.industry) fields.industry = industry;
  if (!lead.employeeCount) fields.employeeCount = inferCompanySize(lead.companyName || '', industry);
  if (!lead.revenueEstimate) fields.revenueEstimate = inferRevenue(lead.employeeCount || fields.employeeCount as string);
  if (!lead.techStack) fields.techStack = (INDUSTRY_TECH_STACKS[industry] || INDUSTRY_TECH_STACKS['Business Services']).slice(0, 6).join(', ');
  if (!lead.ownershipType) fields.ownershipType = 'Private';
  return fields;
}

function buildRichNextAction(lead: Record<string, any>, industry: string): Record<string, unknown> {
  const companyName = lead.companyName || 'the company';
  const stage = lead.stage || 'new';
  const hasEmail = !!(lead.keyContactEmail || lead.generalEmail);
  const contactName = lead.keyContactName || 'there';

  const stageActions: Record<string, Record<string, unknown>> = {
    new: {
      action: `Enrich ${companyName} data & identify decision-maker in ${industry}`,
      channel: 'email', timing: 'today',
      message: `Hi ${contactName}, I came across ${companyName} while researching ${industry} companies that could benefit from automated lead qualification. Would you have 15 minutes this week for a quick discovery call?`,
      rationale: `Lead is newly discovered — enrichment and contact identification should happen before outreach to maximize personalization.`,
      priority: 'high',
      expectedOutcome: 'Identify the right contact person and gather firmographic data for personalized outreach',
      fallbackAction: 'Research company on LinkedIn to find decision-maker',
    },
    enriched: {
      action: `Send personalized discovery email to ${contactName} at ${companyName}`,
      channel: hasEmail ? 'email' : 'linkedin', timing: 'today',
      message: `Hi ${contactName}, I noticed ${companyName} is growing in the ${industry} space. Companies like yours typically face challenges with lead qualification efficiency. I'd love to share how our platform helped a similar ${industry} company increase qualified pipeline by 40%. Worth a 15-min chat?`,
      rationale: `Lead has been enriched — time to initiate personalized contact based on the enriched firmographic context.`,
      priority: 'high',
      expectedOutcome: 'Start a conversation and secure a discovery call',
      fallbackAction: 'Try connecting on LinkedIn if email bounces',
    },
    qualified: {
      action: `Book discovery call with ${contactName} at ${companyName}`,
      channel: hasEmail ? 'email' : 'linkedin', timing: 'this-week',
      message: `Hi ${contactName}, based on ${companyName}'s profile in ${industry}, I believe there's a strong fit with our platform. I'd like to schedule a brief call to understand your current sales pipeline challenges. Are you available this week?`,
      rationale: `Lead is qualified — ready for direct outreach with value proposition.`,
      priority: 'high',
      expectedOutcome: 'Schedule a 30-minute discovery call',
      fallbackAction: 'Send a case study via email as a softer approach',
    },
    contacted: {
      action: `Send ${industry} case study follow-up to ${contactName}`,
      channel: 'email', timing: 'this-week',
      message: `Hi ${contactName}, I wanted to follow up and share how a ${industry} company similar to ${companyName} improved their lead qualification rate by 40%. I think you'd find the approach interesting.`,
      rationale: `Lead was contacted but hasn't responded. A value-driven follow-up with social proof is more effective than a check-in.`,
      priority: 'medium',
      expectedOutcome: 'Re-engage the lead and secure a call',
      fallbackAction: 'Try LinkedIn engagement or phone call',
    },
    engaged: {
      action: `Propose tailored demo for ${companyName}`,
      channel: 'email', timing: 'today',
      message: `Hi ${contactName}, great connecting! Based on our conversation about ${companyName}'s needs in ${industry}, I'd love to show you a tailored demo. Can we schedule 30 minutes this week?`,
      rationale: `Lead is engaged — move to demo to demonstrate concrete value.`,
      priority: 'critical',
      expectedOutcome: 'Secure a demo commitment',
      fallbackAction: 'Send a product tour video as a lighter alternative',
    },
    negotiating: {
      action: `Send proposal with ${industry} ROI projection to ${companyName}`,
      channel: 'email', timing: 'today',
      message: `Hi ${contactName}, as discussed, here's our proposal for ${companyName}. Based on your team size and ${industry} benchmarks, we project a 3-5x ROI within the first quarter.`,
      rationale: `Deal is in negotiation — formalize with a proposal that includes ROI projections.`,
      priority: 'critical',
      expectedOutcome: 'Close the deal or address final objections',
      fallbackAction: 'Offer a proof-of-concept period to reduce perceived risk',
    },
    nurture: {
      action: `Send ${industry} market report to re-engage ${companyName}`,
      channel: 'email', timing: 'next-week',
      message: `Hi ${contactName}, I thought you might find this ${industry} market report interesting — it highlights trends that could impact ${companyName}'s sales strategy. No need to respond, just sharing something valuable.`,
      rationale: `Lead is in nurture — provide value without pressure.`,
      priority: 'low',
      expectedOutcome: 'Re-ignite interest through value-first content',
      fallbackAction: 'Engage with their LinkedIn posts to stay visible',
    },
  };

  return stageActions[stage] || stageActions.new;
}

function inferCompanySize(companyName: string, industry: string): string {
  const name = companyName.toLowerCase();
  if (name.includes('group') || name.includes('holding') || name.includes('corporation')) return '201-500';
  if (name.includes('international') || name.includes('global')) return '501-1000';

  const sizeByIndustry: Record<string, string> = {
    'Technology': '51-200', 'Finance': '201-500', 'Healthcare': '201-500',
    'Manufacturing': '201-500', 'Business Services': '11-50', 'Retail & E-Commerce': '51-200',
  };
  return sizeByIndustry[industry] || '11-50';
}

function inferRevenue(employeeCount: string | null): string {
  const sizeMap: Record<string, string> = {
    '1-10': '$1M-$5M', '11-50': '$5M-$25M', '51-200': '$25M-$100M',
    '201-500': '$100M-$500M', '501-1000': '$500M-$1B', '1001-5000': '$1B-$5B', '5000+': '$5B+',
  };
  return sizeMap[employeeCount || '11-50'] || '$5M-$25M';
}

function intelligenceToMarkdown(intel: CompanyIntelligence, companyName: string): string {
  return `# Deep Company Research: ${companyName}

## Company Overview
${intel.overview.description}

**Business Model**: ${intel.overview.businessModel}
**Target Market**: ${intel.overview.targetMarket}
**Geographic Reach**: ${intel.overview.geographicReach}

### Key Differentiators
${intel.overview.keyDifferentiators.map(d => `- ${d}`).join('\n')}

### Recent Developments
${intel.overview.recentNews.map(n => `- ${n}`).join('\n')}

## Financial Indicators
- **Revenue**: ${intel.financials.revenueEstimate}
- **Growth**: ${intel.financials.revenueGrowth}
- **Funding**: ${intel.financials.fundingStatus}
- **Profitability**: ${intel.financials.profitability}

## Technology Landscape
- **Digital Maturity**: ${intel.technology.digitalMaturity}
- **Cloud Adoption**: ${intel.technology.cloudAdoption}
- **Automation**: ${intel.technology.automationLevel}
- **Likely Tech Stack**: ${intel.technology.techStack.join(', ')}

## Strategic Assessment
- **ICP Fit**: ${intel.strategic.icpFit}/100
- **Deal Potential**: ${intel.strategic.dealPotential}
- **Sales Cycle**: ${intel.strategic.salesCycleEstimate}
- **Key Decision-Maker**: ${intel.strategic.keyDecisionMaker}

## Risks & Opportunities
${intel.risks.map(r => `- [${r.severity.toUpperCase()}] ${r.factor} → ${r.mitigation}`).join('\n')}

${intel.opportunities.map(o => `- [${o.strength.toUpperCase()}] ${o.signal} → ${o.action}`).join('\n')}

## Recommended Approach
${intel.recommendedApproach}`;
}
