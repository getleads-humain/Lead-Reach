/**
 * Lead scoring — single source of truth for the Leads section.
 * ==================================================================
 *
 * Every endpoint that enriches or scores a lead (Enrich tasks,
 * Live Enrich pipeline, AI scoring) MUST use these functions so that:
 *   - tier thresholds are identical everywhere
 *   - dataCompleteness is computed deterministically from the actual
 *     filled fields (never guessed by an LLM)
 *   - the composite leadScore always uses the same dimension weights
 */

// ── Tier system ─────────────────────────────────────────────────
export const TIER_ORDER = ['unqualified', 'cold', 'warm', 'hot', 'super_hot'] as const;
export type LeadTier = (typeof TIER_ORDER)[number];

export function getTierForScore(score: number): LeadTier {
  if (score >= 88) return 'super_hot';
  if (score >= 70) return 'hot';
  if (score >= 45) return 'warm';
  if (score >= 25) return 'cold';
  return 'unqualified';
}

export function tierIndex(tier: string): number {
  const i = TIER_ORDER.indexOf(tier as LeadTier);
  return i === -1 ? 0 : i;
}

// ── Data completeness (deterministic) ───────────────────────────
/**
 * Fields tracked for data completeness. Grouped by importance so the
 * score reflects WHAT is filled, not just how many fields:
 *  - core identity & reachability weigh the most (they are what sales
 *    actually needs to act on a lead).
 */
const COMPLETENESS_GROUPS: Array<{ label: string; fields: string[]; weight: number }> = [
  {
    label: 'identity',
    weight: 0.20,
    fields: ['industry', 'website', 'city', 'country'],
  },
  {
    label: 'reach',
    weight: 0.30,
    fields: ['phoneMain', 'generalEmail', 'keyContactEmail'],
  },
  {
    label: 'people',
    weight: 0.25,
    fields: ['keyContactName', 'keyContactTitle', 'ceoName'],
  },
  {
    label: 'firmographics',
    weight: 0.15,
    fields: ['employeeCount', 'revenueEstimate', 'foundingYear', 'ownershipType'],
  },
  {
    label: 'digital',
    weight: 0.10,
    fields: ['linkedinUrl', 'techStack'],
  },
];

export function computeDataCompleteness(lead: Record<string, unknown>): number {
  let total = 0;
  for (const group of COMPLETENESS_GROUPS) {
    const filled = group.fields.filter(f => {
      const v = lead[f];
      // Literal "null"/"n/a" strings written by older LLM passes must not
      // count as filled data.
      return v !== '[]' && !isEffectivelyEmpty(v);
    }).length;
    total += (filled / group.fields.length) * group.weight;
  }
  return Math.round(total * 100);
}

/** Fields an enrichment pass may fill (Prisma column whitelist). */
export const FILLABLE_FIELDS = [
  'industry', 'subIndustry', 'website', 'hqAddress', 'city', 'stateProvince',
  'country', 'postalCode', 'phoneMain', 'generalEmail', 'supportEmail',
  'ceoName', 'ceoEmail', 'keyContactName', 'keyContactTitle', 'keyContactEmail',
  'employeeCount', 'revenueEstimate', 'foundingYear', 'ownershipType',
  'linkedinUrl', 'techStack', 'naicsCode', 'sicCode',
  'legalName', 'twitterHandle', 'facebookPage',
] as const;

/** Contact-focused subset — used by targeted "find decision makers" passes. */
export const CONTACT_FIELDS = [
  'phoneMain', 'generalEmail', 'ceoName', 'ceoEmail',
  'keyContactName', 'keyContactTitle', 'keyContactEmail', 'linkedinUrl',
  // Personal LinkedIn profile of the key contact / decision maker (schema
  // column existed but was never in the whitelist, so real profile URLs
  // found during contact research were silently discarded).
  'linkedinPersonUrl',
] as const;

/**
 * True when a value is effectively empty — including the literal string
 * "null"/"n/a"/"unknown" that some LLM passes write (see
 * sanitizeEnrichmentPayload) — so those fields remain eligible for future
 * enrichment passes.
 */
export function isEffectivelyEmpty(v: unknown): boolean {
  if (v === null || v === undefined || v === '') return true;
  return /^(null|none|n\/a|nan|unknown|not available|not found|-)$/i.test(String(v).trim());
}

export function emptyFieldsOf(
  lead: Record<string, unknown>,
  allowed: readonly string[] = FILLABLE_FIELDS,
): string[] {
  return allowed.filter(f => isEffectivelyEmpty(lead[f]));
}

/**
 * Keep only whitelisted, currently-empty, non-null keys from an LLM
 * enrichment response. This is the guard that prevents Prisma
 * "Unknown argument" 500s and non-empty-field overwrites.
 *
 * LOCATION-CONSISTENCY GUARD: LLMs frequently answer "Deloitte Middle East
 * (Dubai)" with the GLOBAL parent's headquarters ("2 New Street Square,
 * London") — prompt instructions alone do not stop this (verified live).
 * When the lead already has a city, any newly-filled hqAddress MUST
 * reference that city; otherwise the address belongs to a different entity
 * and is dropped (together with the postalCode from the same pass).
 */
export function sanitizeEnrichmentPayload(
  lead: Record<string, unknown>,
  llmData: Record<string, unknown>,
  allowed: readonly string[] = FILLABLE_FIELDS,
): Record<string, string> {
  const empty = new Set(emptyFieldsOf(lead, allowed));
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(llmData)) {
    if (!empty.has(key) || value === null || value === undefined) continue;
    const strValue = String(value).trim().slice(0, 500);
    // LLMs sometimes answer with the literal STRING "null" / "none" / "n/a"
    // / "unknown" instead of a JSON null (observed live: ceoEmail='null' was
    // written to the DB, inflating dataCompleteness to 100% and permanently
    // blocking the field from future fills). Treat those as null.
    if (/^(null|none|n\/a|nan|unknown|not available|not found|-)$/i.test(strValue)) continue;
    if (strValue === '') continue;
    clean[key] = strValue;
  }

  // Deterministic entity check for location fields
  const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
  const city = norm(lead.city);
  if (city && clean.hqAddress) {
    const addr = norm(clean.hqAddress);
    if (!addr.includes(city)) {
      console.warn(
        `[enrich] Dropped hqAddress "${clean.hqAddress.slice(0, 60)}" — does not reference the lead's city "${String(lead.city)}" (likely the global parent's HQ, not this entity)`,
      );
      delete clean.hqAddress;
      // A postal code extracted from the same wrong-entity answer is
      // equally wrong — drop it too.
      if (clean.postalCode) delete clean.postalCode;
    }
  }

  return clean;
}

// ── Composite score ─────────────────────────────────────────────
/** Canonical dimension weights — used by every scoring path. */
export const SCORE_WEIGHTS = {
  firmographic: 0.25,
  intent: 0.22,
  reachability: 0.20,
  strategic: 0.20,
  dataCompleteness: 0.13,
} as const;

export function clampScore(n: unknown): number {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0;
  return Math.max(0, Math.min(100, Math.round(v)));
}

export function compositeScore(dimensions: {
  firmographicScore: number;
  intentScore: number;
  reachabilityScore: number;
  strategicScore: number;
  dataCompleteness: number;
}): number {
  return Math.round(
    dimensions.firmographicScore * SCORE_WEIGHTS.firmographic +
    dimensions.intentScore * SCORE_WEIGHTS.intent +
    dimensions.reachabilityScore * SCORE_WEIGHTS.reachability +
    dimensions.strategicScore * SCORE_WEIGHTS.strategic +
    dimensions.dataCompleteness * SCORE_WEIGHTS.dataCompleteness
  );
}

// ── Monotonic dimension merge ───────────────────────────────────
/**
 * Merge freshly-scored dimensions into a lead's existing dimensions.
 *
 * WHY: every AI rescoring pass (Enrich "AI Deep Scoring", Live Enrich
 * Phase 3, /ai-score) re-scores the 4 dimensions from the lead snapshot.
 * The LLM sees "Unknown" for fields that were never filled and scores
 * them low — which silently DESTROYS dimension scores established by the
 * discovery pipeline (e.g. intent 85 → 30 on a lead whose intent signals
 * were already researched). Repeated runs ping-pong the composite score
 * down (observed: 94 → 66 in one Live Enrich run).
 *
 * POLICY: enrichment is additive. A rescoring pass may RAISE a dimension
 * (new positive evidence) but may never LOWER one (absence of evidence in
 * a fresh snapshot is not negative evidence — the original score came from
 * signals that are still valid). Dimensions that are 0/null (never scored)
 * accept whatever the new pass returns.
 */
export function mergeDimensionScores(
  existing: {
    firmographicScore?: number | null;
    intentScore?: number | null;
    reachabilityScore?: number | null;
    strategicScore?: number | null;
  },
  fresh: {
    firmographicScore?: number | null;
    intentScore?: number | null;
    reachabilityScore?: number | null;
    strategicScore?: number | null;
  },
): {
  firmographicScore: number;
  intentScore: number;
  reachabilityScore: number;
  strategicScore: number;
  raised: string[];
} {
  const DIM_KEYS = [
    'firmographicScore',
    'intentScore',
    'reachabilityScore',
    'strategicScore',
  ] as const;
  const raised: string[] = [];
  const merged = {} as Record<string, number>;
  for (const key of DIM_KEYS) {
    const prev = clampScore(existing[key]);
    const next = clampScore(fresh[key]);
    // Accept the new value when it improves, or when there was no
    // established score (0 = never scored by the discovery pipeline).
    const take = next > prev || prev === 0 ? next : prev;
    if (take > prev) raised.push(key);
    merged[key] = take;
  }
  return {
    firmographicScore: merged.firmographicScore,
    intentScore: merged.intentScore,
    reachabilityScore: merged.reachabilityScore,
    strategicScore: merged.strategicScore,
    raised,
  };
}

/**
 * Recompute dataCompleteness deterministically and rebuild the composite
 * leadScore + tier from existing dimension scores. Use after ANY field
 * fill so scores never go stale (and never move without new data).
 */
export function refreshDerivedScores(lead: {
  firmographicScore?: number | null;
  intentScore?: number | null;
  reachabilityScore?: number | null;
  strategicScore?: number | null;
} & Record<string, unknown>): {
  dataCompleteness: number;
  leadScore: number;
  leadTier: LeadTier;
} {
  const dataCompleteness = computeDataCompleteness(lead);
  const leadScore = compositeScore({
    firmographicScore: clampScore(lead.firmographicScore),
    intentScore: clampScore(lead.intentScore),
    reachabilityScore: clampScore(lead.reachabilityScore),
    strategicScore: clampScore(lead.strategicScore),
    dataCompleteness,
  });
  return { dataCompleteness, leadScore, leadTier: getTierForScore(leadScore) };
}

// ── Stage progression ───────────────────────────────────────────
const STAGE_ORDER = ['new', 'enriched', 'qualified', 'contacted', 'engaged', 'negotiating', 'closed_won', 'closed_lost', 'nurture'] as const;

/**
 * Advance a lead's stage based on qualification — never regress a lead
 * past a later stage (e.g. contacted stays contacted).
 */
export function nextStage(currentStage: string, leadScore: number): string {
  const idx = STAGE_ORDER.indexOf(currentStage as (typeof STAGE_ORDER)[number]);
  const cur = idx === -1 ? 0 : idx;
  if (cur >= STAGE_ORDER.indexOf('contacted')) return currentStage; // manual pipeline stages
  if (leadScore >= 70) return 'engaged';
  if (leadScore >= 50) return 'qualified';
  if (leadScore >= 25) return 'enriched';
  return currentStage;
}
