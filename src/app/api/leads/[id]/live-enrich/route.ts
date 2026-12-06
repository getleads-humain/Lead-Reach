/**
 * Live Enrich Lead — REAL streaming enrichment pipeline (SSE)
 * ==============================================================================
 * POST /api/leads/[id]/live-enrich
 *
 * Streams Server-Sent Events as each phase executes, so the UI shows
 * genuine live progress (no simulated client-side streaming):
 *
 *   event: step     → { step, phase, label, status, result?, fieldsUpdated?, ... }
 *   event: done     → { tierUpgrade, finalLead, pipelineHealth, steps }
 *   event: error    → { error, steps }
 *
 * Pipeline (all writes whitelisted + deterministic scoring):
 *   Phase 1: Data Gathering (Exa web search + page read + field fill)
 *   Phase 2: BANT Analysis (persisted to bant* columns)
 *   Phase 3: Deep Scoring (4 LLM dimensions + deterministic dataCompleteness)
 *   Phase 4: Gap-Fill Tier Upgrade (targeted contact research — the score
 *            only moves when REAL new data lands, never by LLM decree)
 *   Phase 5: Action Synthesis (notes, marker-safe)
 */

import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { callLLMForJSON, MODEL_PRIMARY } from '@/lib/llm';
import { exaSearch, webRead } from '@/lib/agent-reach-bridge';
import {
  FILLABLE_FIELDS,
  CONTACT_FIELDS,
  TIER_ORDER,
  clampScore,
  computeDataCompleteness,
  compositeScore,
  emptyFieldsOf,
  getTierForScore,
  mergeDimensionScores,
  nextStage,
  sanitizeEnrichmentPayload,
  tierIndex,
} from '@/lib/leads/scoring';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

// ============================================================
// Types
// ============================================================

interface LiveEnrichStep {
  step: string;
  phase: number;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'skipped' | 'failed';
  result?: string;
  data?: Record<string, unknown>;
  fieldsUpdated?: string[];
  scoreImpact?: { dimension: string; before: number; after: number };
  timestamp?: string;
}

interface TierUpgradeResult {
  previousTier: string;
  newTier: string;
  previousScore: number;
  newScore: number;
  upgradeReason: string;
  upgradePath: string[];
  confidence: number;
  remainingGaps: string[];
  recommendedActions: string[];
}

function getUpgradePath(currentTier: string, targetTier: string): string[] {
  const startIdx = tierIndex(currentTier);
  const endIdx = tierIndex(targetTier);
  if (startIdx >= endIdx) return [];
  return TIER_ORDER.slice(startIdx + 1, endIdx + 1);
}

// ============================================================
// Web research (Exa-backed, proven working path)
// ============================================================

async function researchCompany(lead: Record<string, unknown>): Promise<{ text: string; sources: number }> {
  const queries: string[] = [
    `${lead.companyName} ${lead.industry || ''} company revenue employees headquarters`.trim(),
    `${lead.companyName} CEO founder leadership team email contact linkedin`.trim(),
  ];
  // Targeted third query — address/tech-stack gaps need different search
  // terms than leadership/contact queries to surface at all.
  const hasAddressOrTechGap = ['hqAddress', 'postalCode', 'techStack', 'legalName', 'supportEmail']
    .some(f => !lead[f] || /^(null|none|n\/a|unknown|-)$/i.test(String(lead[f]).trim()));
  if (hasAddressOrTechGap) {
    queries.push(`${lead.companyName} office address ${lead.city || lead.country || ''} technology stack`.trim());
  }
  const chunks: string[] = [];
  let sources = 0;

  for (const q of queries) {
    try {
      const res = await exaSearch(q.slice(0, 200), 6);
      if (res.success && res.data.length > 0) {
        sources += res.data.length;
        chunks.push(
          res.data.slice(0, 5).map(r => `${r.title}: ${r.snippet}`).join('\n'),
        );
      }
    } catch { /* search is best-effort */ }
  }

  if (lead.website) {
    try {
      const page = await webRead(String(lead.website), 'text');
      if (page.success && page.data.content) {
        chunks.push(`--- WEBSITE ---\n${page.data.content.slice(0, 3500)}`);
        sources += 1;
      }
    } catch { /* page read is best-effort */ }
  }

  return { text: chunks.join('\n\n'), sources };
}

// ============================================================
// Field-fill pass (shared by Phase 1 & Phase 4)
// ============================================================

async function fillMissingFields(
  leadId: string,
  lead: Record<string, unknown>,
  webData: string,
  focus: 'all' | 'contacts',
): Promise<{ fieldsFilled: string[]; fieldsAttempted: string[]; updatedLead: Record<string, unknown> }> {
  const allowed = focus === 'contacts' ? CONTACT_FIELDS : FILLABLE_FIELDS;
  // isEffectivelyEmpty-aware (literal 'null'/'n/a' strings from older LLM
  // passes stay fillable instead of permanently blocking the field)
  const emptyFields = emptyFieldsOf(lead, allowed);

  if (emptyFields.length === 0) return { fieldsFilled: [], fieldsAttempted: [], updatedLead: lead };

  const enriched = await callLLMForJSON<Record<string, unknown>>(
    `You are a B2B data enrichment specialist for a lead generation platform. Fill in the missing fields for this company using the provided web research data and your knowledge. Return ONLY a valid JSON object with the field names as keys. Use null for fields you absolutely cannot determine — do NOT invent data. Prioritize contact information, decision-maker names, and firmographic details.

ENTITY-CONSISTENCY RULES (critical):
- The target entity is the SPECIFIC business "${lead.companyName}" located in ${lead.city || 'its listed city'}, ${lead.country || 'its listed country'} — NOT its global parent or sibling entities.
- Location fields (hqAddress, city, stateProvince, postalCode) must describe THIS entity's office in the ${lead.city || 'listed city'} region. A global parent's headquarters address is WRONG for this lead — use null instead.
- Emails/phones must belong to this entity, not the global parent, unless the entity genuinely uses the parent domain.`,
    `COMPANY: ${lead.companyName}
CURRENT DATA:
${allowed.filter(f => lead[f]).map(f => `${f}: ${lead[f]}`).join('\n')}

WEB RESEARCH:
${webData || 'No web data available — use your training knowledge'}

MISSING FIELDS TO FILL:
${emptyFields.join(', ')}

IMPORTANT: For contact information, prioritize finding C-level executives (CEO, CTO, VP Sales, VP Marketing) and their emails. Include LinkedIn URLs when possible. Use null when the research does not clearly confirm a value for THIS specific entity.

Return a JSON object with ONLY these missing fields as keys.`,
    { temperature: 0.2, maxTokens: 3000, model: MODEL_PRIMARY, thinkingBudget: 'standard' },
  );

  if (!enriched) return { fieldsFilled: [], fieldsAttempted: emptyFields, updatedLead: lead };

  // Whitelist guard: only empty + allowed columns ever reach Prisma
  const payload = sanitizeEnrichmentPayload(lead, enriched, allowed);
  if (Object.keys(payload).length === 0) return { fieldsFilled: [], fieldsAttempted: emptyFields, updatedLead: lead };

  const updatedLead = (await db.lead.update({
    where: { id: leadId },
    data: { ...payload, enrichedAt: new Date() },
  })) as unknown as Record<string, unknown>;

  return { fieldsFilled: Object.keys(payload), fieldsAttempted: emptyFields, updatedLead };
}

// ============================================================
// Main Handler — SSE stream
// ============================================================

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: leadId } = await params;
  if (!leadId) {
    return new Response(JSON.stringify({ error: 'Lead ID is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const lead = await db.lead.findUnique({ where: { id: leadId } });
  if (!lead) {
    return new Response(JSON.stringify({ error: 'Lead not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const body = await request.json().catch(() => ({})) as { targetTier?: string };
  const targetTier = body.targetTier || 'super_hot';

  const encoder = new TextEncoder();
  const steps: LiveEnrichStep[] = [];

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      // step helper — tracks + streams a step's state
      const trackStep = (step: LiveEnrichStep) => {
        const existing = steps.find(s => s.step === step.step);
        if (existing) {
          Object.assign(existing, step, { timestamp: new Date().toISOString() });
          send('step', existing);
          return existing;
        }
        step.timestamp = new Date().toISOString();
        steps.push(step);
        send('step', step);
        return step;
      };

      let updatedLead = lead as unknown as Record<string, unknown>;

      const dataCompletenessBefore = lead.dataCompleteness || 0;
      const scoreBefore = lead.leadScore || 0;
      const tierBefore = lead.leadTier || 'unqualified';

      try {
        // ─── PHASE 1: Data Gathering ────────────────────────────────
        const step1 = trackStep({
          step: 'data_gathering', phase: 1, label: 'Data Gathering & Web Research', status: 'running',
        });

        const { text: webData, sources } = await researchCompany(updatedLead);

        const fill1 = await fillMissingFields(leadId, updatedLead, webData, 'all');
        updatedLead = fill1.updatedLead;

        step1.status = 'completed';
        step1.fieldsUpdated = fill1.fieldsFilled;
        step1.result = fill1.fieldsFilled.length > 0
          ? `Researched ${sources} sources — filled ${fill1.fieldsFilled.length} fields: ${fill1.fieldsFilled.join(', ')}`
          : fill1.fieldsAttempted.length > 0
          ? `Researched ${sources} sources — could not verify ${fill1.fieldsAttempted.length} remaining field(s) (${fill1.fieldsAttempted.slice(0, 5).join(', ')}${fill1.fieldsAttempted.length > 5 ? ', …' : ''}); personal emails and direct lines are rarely public`
          : `Researched ${sources} sources — all trackable fields already filled`;
        step1.data = { sources, fieldsAttempted: fill1.fieldsAttempted };
        trackStep(step1);

        // ─── PHASE 2: BANT Analysis (persisted) ─────────────────────
        const step2 = trackStep({
          step: 'bant_analysis', phase: 2, label: 'BANT Qualification Analysis', status: 'running',
        });

        try {
          const bant = await callLLMForJSON<{
            budget: { score: number; evidence: string; gap: string };
            authority: { score: number; evidence: string; gap: string };
            need: { score: number; evidence: string; gap: string };
            timeline: { score: number; evidence: string; gap: string };
            overallBANTScore: number;
            keyInsight: string;
          }>(
            `You are a B2B sales qualification expert. Analyze this lead using the BANT framework. Base every judgment on the actual data provided — never invent evidence. Return ONLY valid JSON.`,
            `LEAD PROFILE:
Company: ${updatedLead.companyName}
Industry: ${updatedLead.industry || 'Unknown'}
Employees: ${updatedLead.employeeCount || 'Unknown'}
Revenue: ${updatedLead.revenueEstimate || 'Unknown'}
Key Contact: ${updatedLead.keyContactName || 'Unknown'}${updatedLead.keyContactTitle ? ` (${updatedLead.keyContactTitle})` : ''}
CEO: ${updatedLead.ceoName || 'Unknown'}
Website: ${updatedLead.website || 'Unknown'}
Tech Stack: ${updatedLead.techStack || 'Unknown'}
City: ${updatedLead.city || 'Unknown'}, ${updatedLead.country || 'Unknown'}

For each BANT dimension return: score (0-100), evidence (specific signals found in the data), gap (what's missing).

Return JSON: budget, authority, need, timeline (each {score, evidence, gap}), overallBANTScore (0-100), keyInsight.`,
            { temperature: 0.3, maxTokens: 2000, model: MODEL_PRIMARY, thinkingBudget: 'standard' },
          );

          if (bant) {
            // Persist BANT to dedicated columns (survives reload)
            updatedLead = (await db.lead.update({
              where: { id: leadId },
              data: {
                bantBudget: `${bant.budget.score}/100 — ${bant.budget.evidence}`.slice(0, 500),
                bantAuthority: `${bant.authority.score}/100 — ${bant.authority.evidence}`.slice(0, 500),
                bantNeed: `${bant.need.score}/100 — ${bant.need.evidence}`.slice(0, 500),
                bantTimeline: `${bant.timeline.score}/100 — ${bant.timeline.evidence}`.slice(0, 500),
                bantSummary: `${bant.overallBANTScore}/100 — ${bant.keyInsight}`.slice(0, 500),
              },
            })) as unknown as Record<string, unknown>;

            step2.status = 'completed';
            step2.result = `BANT ${bant.overallBANTScore}/100 — ${bant.keyInsight}`;
            step2.fieldsUpdated = ['bantBudget', 'bantAuthority', 'bantNeed', 'bantTimeline', 'bantSummary'];
            step2.data = { bant };
          } else {
            step2.status = 'failed';
            step2.result = 'BANT analysis unavailable (AI did not return valid data)';
          }
        } catch (err) {
          console.warn('[live-enrich] BANT analysis failed:', err);
          step2.status = 'failed';
          step2.result = 'BANT analysis failed — continuing pipeline';
        }
        trackStep(step2);

        // ─── PHASE 3: Deep Scoring ──────────────────────────────────
        const step3 = trackStep({
          step: 'deep_scoring', phase: 3, label: '5-Dimension Deep Scoring', status: 'running',
        });

        try {
          const scoring = await callLLMForJSON<{
            firmographicScore: number;
            intentScore: number;
            reachabilityScore: number;
            strategicScore: number;
            scoreRationale: string;
          }>(
            `You are a B2B lead scoring expert. Score this lead across 4 dimensions on a 0-100 scale based STRICTLY on the data available. Do not inflate — a lead with weak signals scores low. IMPORTANT: the lead already carries dimension scores from earlier research passes (listed as CURRENT SCORES). Treat those as the floor — score HIGHER only when you find new positive evidence, and never below the current value without concrete negative evidence. Return ONLY valid JSON.`,
            `Company: ${updatedLead.companyName}
Industry: ${updatedLead.industry || 'Unknown'}
City: ${updatedLead.city || 'Unknown'}, Country: ${updatedLead.country || 'Unknown'}
Employees: ${updatedLead.employeeCount || 'Unknown'}
Revenue: ${updatedLead.revenueEstimate || 'Unknown'}
Website: ${updatedLead.website || 'Unknown'}
Key Contact: ${updatedLead.keyContactName || 'Unknown'}${updatedLead.keyContactTitle ? ` (${updatedLead.keyContactTitle})` : ''}
Key Contact Email: ${updatedLead.keyContactEmail || 'Unknown'}
CEO: ${updatedLead.ceoName || 'Unknown'}
Phone: ${updatedLead.phoneMain || 'Unknown'}
Email: ${updatedLead.generalEmail || 'Unknown'}
LinkedIn: ${updatedLead.linkedinUrl || 'Unknown'}
Tech Stack: ${updatedLead.techStack || 'Unknown'}
BANT summary: ${updatedLead.bantSummary || 'Not analyzed'}

CURRENT SCORES (floor — do not score below without cited negative evidence):
firmographicScore: ${updatedLead.firmographicScore ?? 'not scored'}
intentScore: ${updatedLead.intentScore ?? 'not scored'}
reachabilityScore: ${updatedLead.reachabilityScore ?? 'not scored'}
strategicScore: ${updatedLead.strategicScore ?? 'not scored'}

Return JSON with: firmographicScore, intentScore, reachabilityScore, strategicScore (each 0-100), scoreRationale.`,
            { temperature: 0.2, maxTokens: 1500, model: MODEL_PRIMARY, thinkingBudget: 'standard' },
          );

          if (scoring) {
            // MONOTONIC MERGE — a rescoring pass may RAISE a dimension (new
            // positive evidence) but never LOWER one. Before this guard, the
            // LLM saw "Unknown" contact fields and scored intent 85 → 30,
            // tanking the composite 90 → 66 in a single run.
            const merged = mergeDimensionScores(
              {
                firmographicScore: updatedLead.firmographicScore as number | null,
                intentScore: updatedLead.intentScore as number | null,
                reachabilityScore: updatedLead.reachabilityScore as number | null,
                strategicScore: updatedLead.strategicScore as number | null,
              },
              scoring,
            );
            const firmographicScore = merged.firmographicScore;
            const intentScore = merged.intentScore;
            const reachabilityScore = merged.reachabilityScore;
            const strategicScore = merged.strategicScore;
            // dataCompleteness is DETERMINISTIC — never LLM-guessed
            const dataCompleteness = computeDataCompleteness(updatedLead);

            const leadScore = compositeScore({
              firmographicScore, intentScore, reachabilityScore, strategicScore, dataCompleteness,
            });
            const leadTier = getTierForScore(leadScore);
            const newStage = nextStage(String(updatedLead.stage || 'new'), leadScore);

            updatedLead = (await db.lead.update({
              where: { id: leadId },
              data: {
                firmographicScore, intentScore, reachabilityScore, strategicScore,
                dataCompleteness, leadScore, leadTier,
                stage: newStage,
                ...(newStage === 'qualified' && !updatedLead.qualifiedAt ? { qualifiedAt: new Date() } : {}),
              },
            })) as unknown as Record<string, unknown>;

            step3.status = 'completed';
            step3.result = `Scored ${leadScore}/100 (${leadTier}) — Firm:${firmographicScore} Intent:${intentScore} Reach:${reachabilityScore} Strat:${strategicScore} Data:${dataCompleteness}`;
            step3.scoreImpact = { dimension: 'overall', before: scoreBefore, after: leadScore };
            step3.data = {
              scores: { firmographicScore, intentScore, reachabilityScore, strategicScore, dataCompleteness },
              rationale: scoring.scoreRationale,
            };
          } else {
            step3.status = 'failed';
            step3.result = 'Deep scoring unavailable (AI did not return valid data)';
          }
        } catch (err) {
          console.error('[live-enrich] Deep scoring failed:', err);
          step3.status = 'failed';
          step3.result = 'Deep scoring failed';
        }
        trackStep(step3);

        // ─── PHASE 4: Gap-Fill Tier Upgrade (honest) ────────────────
        // No LLM score override. Instead: research the exact missing
        // fields that lift reachability/data, then recompute scores.
        // The score only moves when REAL new data lands.
        const step4 = trackStep({
          step: 'tier_upgrade', phase: 4, label: 'Tier Upgrade Engine', status: 'running',
        });

        const midScore = (updatedLead.leadScore as number) || 0;
        const midTier = (updatedLead.leadTier as string) || 'unqualified';
        let phase4Filled: string[] = [];

        try {
          if (midTier !== targetTier && midScore < 88) {
            const gapResearch = await researchCompany(updatedLead);
            const fill4 = await fillMissingFields(leadId, updatedLead, gapResearch.text, 'contacts');
            updatedLead = fill4.updatedLead;
            phase4Filled = fill4.fieldsFilled;

            // Recompute deterministically from whatever actually landed
            const dataCompleteness = computeDataCompleteness(updatedLead);
            const leadScore = compositeScore({
              firmographicScore: clampScore(updatedLead.firmographicScore),
              intentScore: clampScore(updatedLead.intentScore),
              reachabilityScore: clampScore(updatedLead.reachabilityScore),
              strategicScore: clampScore(updatedLead.strategicScore),
              dataCompleteness,
            });
            const leadTier = getTierForScore(leadScore);

            if (leadScore !== midScore || leadTier !== midTier) {
              const newStage = nextStage(String(updatedLead.stage || 'new'), leadScore);
              updatedLead = (await db.lead.update({
                where: { id: leadId },
                data: {
                  dataCompleteness, leadScore, leadTier,
                  stage: newStage,
                  ...(newStage === 'qualified' && !updatedLead.qualifiedAt ? { qualifiedAt: new Date() } : {}),
                },
              })) as unknown as Record<string, unknown>;
            }

            const remaining = (CONTACT_FIELDS as readonly string[]).filter(f => !updatedLead[f]);

            step4.status = 'completed';
            step4.result = phase4Filled.length > 0
              ? `Targeted research filled ${phase4Filled.length} contact field(s) — score ${midScore} → ${leadScore} (${midTier} → ${leadTier})`
              : `No additional verifiable data found — score stays ${leadScore} (${leadTier})`;
            step4.fieldsUpdated = phase4Filled;
            step4.scoreImpact = { dimension: 'overall', before: midScore, after: leadScore };
            step4.data = {
              upgrade: {
                previousTier: midTier,
                newTier: leadTier,
                previousScore: midScore,
                newScore: leadScore,
                reasoning: phase4Filled.length > 0
                  ? `Real data gained: ${phase4Filled.join(', ')}`
                  : 'No new verifiable data — no score change without evidence',
                bonusSignals: phase4Filled,
                remainingGaps: remaining,
              },
            };
          } else {
            step4.status = 'completed';
            step4.result = `Already at ${midTier} tier (${midScore}/100) — target achieved`;
            step4.data = {
              upgrade: {
                previousTier: midTier,
                newTier: midTier,
                previousScore: midScore,
                newScore: midScore,
                reasoning: 'Already at or above target tier',
                bonusSignals: [],
                remainingGaps: [],
              },
            };
          }
        } catch (err) {
          console.error('[live-enrich] Tier upgrade phase failed:', err);
          step4.status = 'failed';
          step4.result = 'Tier upgrade analysis failed';
        }
        trackStep(step4);

        // ─── PHASE 5: Action Synthesis ──────────────────────────────
        const step5 = trackStep({
          step: 'action_synthesis', phase: 5, label: 'Action Synthesis & Outreach Strategy', status: 'running',
        });

        try {
          const actionResult = await callLLMForJSON<{
            nextActions: Array<{ action: string; priority: string; impact: string; timeline: string }>;
            outreachStrategy: { channel: string; angle: string; subject: string; keyPoints: string[] };
            superHotRoadmap: string[];
            estimatedDealSize: string;
            conversionProbability: string;
          }>(
            `You are a B2B sales strategy expert. Based on the enriched lead data, provide a concrete action plan. Return ONLY valid JSON.`,
            `ENRICHED LEAD:
Company: ${updatedLead.companyName}
Industry: ${updatedLead.industry || 'Unknown'}
Current Score: ${updatedLead.leadScore}/100 (${updatedLead.leadTier})
Employees: ${updatedLead.employeeCount || 'Unknown'}
Revenue: ${updatedLead.revenueEstimate || 'Unknown'}
Key Contact: ${updatedLead.keyContactName || 'Unknown'}${updatedLead.keyContactTitle ? ` (${updatedLead.keyContactTitle})` : ''}
Key Contact Email: ${updatedLead.keyContactEmail || 'Unknown'}
CEO: ${updatedLead.ceoName || 'Unknown'}
Phone: ${updatedLead.phoneMain || 'Unknown'}
BANT: ${updatedLead.bantSummary || 'Not analyzed'}

Provide:
1. nextActions: 3-5 specific actions (priority, impact, timeline)
2. outreachStrategy: {channel, angle, subject, keyPoints}
3. superHotRoadmap: concrete steps to reach super_hot (88+)
4. estimatedDealSize: realistic deal size range
5. conversionProbability: realistic percentage with rationale`,
            { temperature: 0.4, maxTokens: 2000, model: MODEL_PRIMARY, thinkingBudget: 'standard' },
          );

          if (actionResult) {
            const synthesisNote = `\n\n[Action Synthesis — ${new Date().toLocaleDateString()}]\nNext Actions: ${actionResult.nextActions.map(a => a.action).join('; ')}\nOutreach: ${actionResult.outreachStrategy.channel} — ${actionResult.outreachStrategy.angle}\nDeal Size: ${actionResult.estimatedDealSize}\nConversion: ${actionResult.conversionProbability}`;

            updatedLead = (await db.lead.update({
              where: { id: leadId },
              data: { notes: `${updatedLead.notes || ''}${synthesisNote}` },
            })) as unknown as Record<string, unknown>;

            step5.status = 'completed';
            step5.result = `Synthesized ${actionResult.nextActions.length} actions — ${actionResult.outreachStrategy.channel} outreach recommended`;
            step5.data = { actions: actionResult };
          } else {
            step5.status = 'failed';
            step5.result = 'Action synthesis unavailable (AI did not return valid data)';
          }
        } catch (err) {
          console.error('[live-enrich] Action synthesis failed:', err);
          step5.status = 'failed';
          step5.result = 'Action synthesis failed';
        }
        trackStep(step5);

        // ─── Final result ───────────────────────────────────────────
        const finalLead = await db.lead.findUnique({ where: { id: leadId } });
        const final = (finalLead ?? {}) as Record<string, unknown>;
        const dataCompletenessAfter = (final.dataCompleteness as number) || 0;
        const scoreAfter = (final.leadScore as number) || 0;
        const tierAfter = (final.leadTier as string) || 'unqualified';

        const pipelineHealth = {
          dataCompletenessBefore,
          dataCompletenessAfter,
          fieldsEnriched: (step1.fieldsUpdated?.length || 0) + phase4Filled.length,
          scoreImprovement: scoreAfter - scoreBefore,
          tierUpgradeAchieved: tierIndex(tierAfter) > tierIndex(tierBefore),
          pipelineEfficiency: Math.round(
            (steps.filter(s => s.status === 'completed').length / steps.length) * 100,
          ),
        };

        const upgradeData = (step4.data?.upgrade || {}) as Record<string, unknown>;

        const tierUpgrade: TierUpgradeResult = {
          previousTier: tierBefore,
          newTier: tierAfter,
          previousScore: scoreBefore,
          newScore: scoreAfter,
          upgradeReason: String(upgradeData.reasoning || 'Pipeline enrichment applied'),
          upgradePath: getUpgradePath(tierBefore, tierAfter),
          confidence: pipelineHealth.fieldsEnriched > 0 ? 0.9 : 0.5,
          remainingGaps: (upgradeData.remainingGaps as string[]) ||
            (CONTACT_FIELDS as readonly string[]).filter(f => !final[f]),
          recommendedActions: ((step5.data?.actions as { nextActions?: Array<{ action: string }> })?.nextActions || [])
            .map(a => a.action),
        };

        send('done', {
          leadId,
          steps,
          tierUpgrade,
          finalLead: JSON.parse(JSON.stringify(finalLead)),
          pipelineHealth,
        });
        controller.close();
      } catch (error) {
        console.error('[live-enrich] Fatal error:', error);
        send('error', {
          error: error instanceof Error ? error.message : 'Live enrichment failed',
          steps,
        });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
