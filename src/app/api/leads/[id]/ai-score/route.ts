/**
 * /api/leads/[id]/ai-score
 *
 * AI-powered lead scoring endpoint.
 *
 * Loads the lead (with related campaign, outreach, and enrichment data),
 * hands it to glm-4.6v-flash / glm-4.7-flash, and returns:
 *
 *   - Overall fit score (0-100)
 *   - Tier classification (hot / warm / cold)
 *   - Per-dimension scoring: firmographic, technographic, behavioral, situational, economic
 *   - Recommended next actions
 *   - Risk factors
 *   - Confidence level
 *
 * Optionally updates the lead's leadScore + leadTier in the database
 * when body.applyUpdate === true.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { callLLMForJSON, MODEL_PRIMARY } from '@/lib/llm';
import {
  clampScore,
  computeDataCompleteness,
  compositeScore,
  getTierForScore,
  mergeDimensionScores,
  nextStage,
} from '@/lib/leads/scoring';

export const maxDuration = 120;
export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: leadId } = await params;
    if (!leadId) {
      return NextResponse.json({ error: 'Lead ID is required' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({} as Record<string, unknown>));
    const applyUpdate = body?.applyUpdate === true;
    const icpCriteria = (body?.icpCriteria as Record<string, unknown> | undefined) || undefined;

    const lead = await db.lead.findUnique({
      where: { id: leadId },
      include: {
        campaign: {
          select: { id: true, name: true, targetIndustry: true, targetLocation: true, targetCompanySize: true },
        },
        outreach: {
          take: 20,
          orderBy: { createdAt: 'desc' },
          select: { id: true, channel: true, type: true, status: true, subject: true, createdAt: true },
        },
      },
    });

    if (!lead) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }

    const leadSnapshot = {
      company: {
        name: lead.companyName,
        industry: lead.industry,
        subIndustry: lead.subIndustry,
        website: lead.website,
        location: { city: lead.city, state: lead.stateProvince, country: lead.country },
        employeeCount: lead.employeeCount,
        revenueEstimate: lead.revenueEstimate,
        foundingYear: lead.foundingYear,
        ownershipType: lead.ownershipType,
        techStack: lead.techStack,
        linkedinUrl: lead.linkedinUrl,
      },
      contact: {
        name: lead.keyContactName,
        title: lead.keyContactTitle,
        email: lead.keyContactEmail,
        linkedin: lead.linkedinUrl,
      },
      campaign: lead.campaign,
      currentStage: lead.stage,
      currentTier: lead.leadTier,
      currentScore: lead.leadScore,
      currentDimensionScores: {
        firmographicScore: lead.firmographicScore ?? null,
        intentScore: lead.intentScore ?? null,
        reachabilityScore: lead.reachabilityScore ?? null,
        strategicScore: lead.strategicScore ?? null,
      },
      notes: lead.notes,
      outreachHistory: lead.outreach.map(o => ({
        channel: o.channel,
        type: o.type,
        status: o.status,
        subject: o.subject,
        when: o.createdAt,
      })),
      icpCriteria,
    };

    const systemPrompt = `You are a senior B2B lead qualification expert. Given a lead snapshot (company, contact, campaign context, outreach history, and optional ICP criteria), score the lead and produce structured qualification analysis as JSON with this EXACT shape:

{
  "overallScore": number (0-100),
  "tier": "super_hot" | "hot" | "warm" | "cold" | "unqualified",
  "confidence": number (0-1),
  "dimensions": {
    "firmographicScore": { "score": 0-100, "rationale": "1-2 sentences with specific data" },
    "intentScore": { "score": 0-100, "rationale": "1-2 sentences" },
    "reachabilityScore": { "score": 0-100, "rationale": "1-2 sentences" },
    "strategicScore": { "score": 0-100, "rationale": "1-2 sentences" }
  },
  "signals": {
    "positive": ["Signal 1", "Signal 2"],
    "negative": ["Signal 1"],
    "missing": ["Data point we don't have but should"]
  },
  "recommendedActions": [
    "Concrete action 1",
    "Concrete action 2",
    "Concrete action 3"
  ],
  "riskFactors": [
    "Risk 1 with specific data reference"
  ],
  "nextBestChannel": "email" | "linkedin" | "phone",
  "outreachAngle": "1-2 sentence recommended angle for outreach"
}

The four dimensions are the platform's canonical scoring dimensions (data completeness is computed separately from the actual filled fields):
- firmographicScore: industry/size/revenue/geo fit
- intentScore: buying signals, engagement, timing
- reachabilityScore: ability to actually reach a decision maker (contacts, email, phone, linkedin)
- strategicScore: strategic account value (growth, tech fit, market position)

Rules:
- Use 50 as the neutral midpoint when data is missing — don't default to 0.
- The lead may already carry dimension scores established by earlier research passes (see CURRENT DIMENSION SCORES in the snapshot). Treat those as the floor: score higher only when you find new positive evidence in the snapshot, and never below the existing value without concrete negative evidence you can cite.
- Reference specific data points (revenue, industry, employee count, outreach status) in rationales.
- Make recommendedActions concrete and specific (e.g. "Send LinkedIn connection request to {contact}").
- Always respond in English.
- Return ONLY valid JSON.`;

    const userMessage = `LEAD SNAPSHOT:\n${JSON.stringify(leadSnapshot, null, 2)}\n\nScore this lead now.`;

    const scoring = await callLLMForJSON<{
      overallScore?: number;
      tier?: string;
      confidence?: number;
      dimensions?: Record<string, { score: number; rationale: string }>;
      signals?: { positive: string[]; negative: string[]; missing: string[] };
      recommendedActions?: string[];
      riskFactors?: string[];
      nextBestChannel?: string;
      outreachAngle?: string;
    }>(systemPrompt, userMessage, {
      temperature: 0.3,
      maxTokens: 3000,
      model: MODEL_PRIMARY,
      thinkingBudget: 'standard',
    });

    if (!scoring) {
      return NextResponse.json({
        scoring: getDefaultScoring(leadSnapshot),
        degraded: true,
      });
    }

    // Canonical dimension scores → persist the platform's 5 score columns.
    // dataCompleteness is DETERMINISTIC (computed from filled fields), and
    // overallScore/tier are rebuilt from the canonical weights — the LLM's
    // own overallScore is advisory only, so scoring can never drift from
    // the stored dimensions.
    //
    // MONOTONIC MERGE: a fresh LLM pass may RAISE a dimension (new positive
    // evidence) but never LOWER one — the LLM sees "Unknown" for unfilled
    // fields and would otherwise destroy discovery-pipeline scores
    // (observed: intent 85 → 30 on a fully-researched lead).
    const dims = scoring.dimensions || {};
    const merged = mergeDimensionScores(
      {
        firmographicScore: lead.firmographicScore,
        intentScore: lead.intentScore,
        reachabilityScore: lead.reachabilityScore,
        strategicScore: lead.strategicScore,
      },
      {
        firmographicScore: clampScore(dims.firmographicScore?.score ?? lead.firmographicScore ?? 40),
        intentScore: clampScore(dims.intentScore?.score ?? lead.intentScore ?? 40),
        reachabilityScore: clampScore(dims.reachabilityScore?.score ?? lead.reachabilityScore ?? 40),
        strategicScore: clampScore(dims.strategicScore?.score ?? lead.strategicScore ?? 40),
      },
    );
    const firmographicScore = merged.firmographicScore;
    const intentScore = merged.intentScore;
    const reachabilityScore = merged.reachabilityScore;
    const strategicScore = merged.strategicScore;
    const dataCompleteness = computeDataCompleteness(lead as unknown as Record<string, unknown>);

    const overallScore = compositeScore({
      firmographicScore, intentScore, reachabilityScore, strategicScore, dataCompleteness,
    });
    const tier = getTierForScore(overallScore);

    scoring.overallScore = overallScore;
    scoring.tier = tier;
    // Show the MERGED (persisted) dimension scores in the response so the
    // UI panel always matches the database.
    if (dims.firmographicScore) dims.firmographicScore.score = firmographicScore;
    if (dims.intentScore) dims.intentScore.score = intentScore;
    if (dims.reachabilityScore) dims.reachabilityScore.score = reachabilityScore;
    if (dims.strategicScore) dims.strategicScore.score = strategicScore;

    // Optionally persist ALL dimension scores + recomputed composite
    if (applyUpdate) {
      try {
        const stage = nextStage(lead.stage, overallScore);
        await db.lead.update({
          where: { id: leadId },
          data: {
            firmographicScore,
            intentScore,
            reachabilityScore,
            strategicScore,
            dataCompleteness,
            leadScore: overallScore,
            leadTier: tier,
            stage,
            ...(stage === 'qualified' && !lead.qualifiedAt ? { qualifiedAt: new Date() } : {}),
          },
        });
      } catch (updateError) {
        console.warn('[ai-score] Failed to persist update:', updateError);
      }
    }

    return NextResponse.json({ scoring, applied: applyUpdate, lead: applyUpdate ? await db.lead.findUnique({ where: { id: leadId } }) : undefined });
  } catch (error) {
    console.error('[leads/ai-score] Error:', error);
    return NextResponse.json(
      { error: 'Failed to score lead', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

function getDefaultScoring(snapshot: { currentScore: number | null; currentTier: string | null; company: { industry: string | null; revenueEstimate: string | null; employeeCount: string | null } }) {
  const score = snapshot.currentScore ?? 50;
  const tier = getTierForScore(score);
  return {
    overallScore: score,
    tier,
    confidence: 0.4,
    dimensions: {
      firmographicScore: { score, rationale: `Based on industry: ${snapshot.company.industry || 'unknown'}.` },
      intentScore: { score: 50, rationale: 'Limited intent data available.' },
      reachabilityScore: { score: 50, rationale: 'Limited reachability data available.' },
      strategicScore: { score: 50, rationale: 'Limited strategic data available.' },
    },
    signals: {
      positive: [],
      negative: [],
      missing: ['Tech stack data', 'Recent news', 'Trigger events'],
    },
    recommendedActions: ['Enrich lead with more data', 'Research company news', 'Identify trigger events'],
    riskFactors: ['AI scoring failed — using baseline fallback score.'],
    nextBestChannel: 'email' as const,
    outreachAngle: 'Reference their industry context and offer a quick discovery call.',
  };
}
