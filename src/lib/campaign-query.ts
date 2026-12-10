/**
 * Campaign Query Builder — shared lead-discovery query logic
 * ============================================================
 *
 * WHY THIS EXISTS
 * ===============
 * The campaign discovery pipeline used to build its web-search query as
 * `targetIndustry || campaign.name`. The Industry field is a BROAD
 * category from a fixed dropdown ("Agriculture", "Technology", …), while
 * the user's MAIN keywords live in the campaign name
 * (e.g. "Saffron Bulb Suppliers - High Yield Indoor Vertical Farming")
 * or in the explicit Search Keywords field.
 *
 * Result: a campaign named "Saffron Bulb Suppliers …" with industry
 * "Agriculture" searched for the single word "Agriculture" and saved
 * junk leads (USDA, university rankings, farming magazines). The user's
 * main keywords were completely ignored.
 *
 * This module centralizes the CORRECT priority for every pipeline entry
 * point (SSE stream, legacy worker spawn, run-pipeline route):
 *
 *   1. searchKeywords   — explicit main keywords typed by the user
 *   2. campaign name    — users type their real intent here
 *                         (unless the name is generic like "Q1 Outreach")
 *   3. targetIndustry   — broad fallback for generic names
 *
 * It also provides a keyword-relevance filter so that search results
 * which match NONE of the main keywords (the "minor keyword" noise the
 * broad industry query produced) are rejected before being saved as
 * leads.
 */

// ── Types ─────────────────────────────────────────────────────────

export interface CampaignQueryInput {
  name: string;
  description?: string | null;
  targetIndustry?: string | null;
  targetLocation?: string | null;
  targetCompanySize?: string | null;
  searchKeywords?: string | null;
}

export interface SearchResultLike {
  title: string;
  url: string;
  snippet?: string;
}

export interface SubjectMatchProfile {
  /** First distinctive tokens of the subject — the MAIN keywords (weight 2). */
  headTokens: string[];
  /** All distinctive tokens of the subject (weight 1 each). */
  allTokens: string[];
}

// ── Generic campaign-name detection ───────────────────────────────

/**
 * Words that carry no targeting intent. A campaign name consisting ONLY
 * of these (plus numbers) is "generic" — e.g. "Task23 Test Campaign",
 * "Q1 Outreach", "New Campaign" — and should fall back to the industry
 * as the search subject.
 */
const GENERIC_NAME_WORDS = new Set([
  'campaign', 'campaigns', 'test', 'testing', 'tests', 'demo', 'sample',
  'example', 'draft', 'outreach', 'pipeline', 'project', 'plan', 'task',
  'tasks', 'lead', 'leads', 'leadgen', 'gen', 'idea', 'new', 'my', 'the',
  'a', 'an', 'temp', 'temporary', 'copy', 'try', 'run', 'sandbox',
  'scratch', 'backup', 'untitled', 'campaign1',
  // Common placeholder/label words seen in real campaign names — "Test
  // Campaign Alpha" with industry "Accounting" used to search the literal
  // name and find nothing, because "alpha" wasn't recognized as a label
  // word and the industry fallback therefore never engaged.
  'alpha', 'beta', 'gamma', 'delta', 'omega', 'version', 'final', 'one',
  'two', 'three', 'first', 'second', 'third', 'foo', 'bar', 'baz', 'asdf',
  'qwerty', 'xyz', 'abc', 'hello', 'world', 'thing', 'things', 'stuff',
  'random', 'whatever', 'test1', 'test2', 'again', 'please', 'work',
]);

/**
 * Is this campaign name a real targeting statement ("Vegan Bakeries in
 * Austin") or just a label ("Task23 Test Campaign")?
 */
export function isGenericCampaignName(name: string): boolean {
  const tokens = (name || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;
  const meaningful = tokens.filter((t) => {
    // Strip leading/trailing digit runs so "task23" → "task", "q1" → "q"
    const stripped = t.replace(/^\d+/, '').replace(/\d+$/, '');
    if (!stripped || stripped.length < 3) return false;
    return !GENERIC_NAME_WORDS.has(stripped);
  });
  return meaningful.length === 0;
}

// ── Subject resolution ────────────────────────────────────────────

/**
 * Resolve the MAIN search subject for a campaign.
 *
 * Priority:
 *   1. searchKeywords — the user typed exactly what to search for
 *   2. campaign name  — users type their intent here ("Accounting Firms
 *                       in Dubai"); skipped when the name is a generic
 *                       label ("Task23 Test Campaign")
 *   3. targetIndustry — broad dropdown category, last resort
 */
export function resolveSearchSubject(campaign: CampaignQueryInput): string {
  const keywords = campaign.searchKeywords?.trim();
  if (keywords) return keywords;

  const name = campaign.name?.trim() || '';
  const industry = campaign.targetIndustry?.trim() || '';

  if (name && !isGenericCampaignName(name)) return name;
  if (industry) return industry;
  return name;
}

/**
 * The "core" of a subject for query variations: when the subject has a
 * " - " / " – " / " | " qualifier, the first segment is the head
 * ("Saffron Bulb Suppliers - High Yield Indoor Vertical Farming" →
 * "Saffron Bulb Suppliers").
 */
function coreSubject(subject: string): string {
  for (const sep of [' - ', ' – ', ' — ', ' | ']) {
    const idx = subject.indexOf(sep);
    if (idx >= 8 && subject.length - (idx + sep.length) >= 4) {
      return subject.slice(0, idx).trim();
    }
  }
  return subject;
}

// ── Query building ────────────────────────────────────────────────

/**
 * Build the primary discovery query from the campaign fields.
 *
 *   subject (see resolveSearchSubject) + " in <location>"
 *   (location appended only when its primary token — e.g. "Dubai" from
 *   "Dubai, UAE" — is not already part of the subject)
 *
 * The company size and free-text description are NEVER part of the
 * query: they are filters/context, not search terms.
 */
export function buildDiscoveryQuery(campaign: CampaignQueryInput): string {
  const subject = resolveSearchSubject(campaign);
  if (!subject) return '';

  const location = campaign.targetLocation?.trim();
  if (location) {
    const primaryLocation = location.split(',')[0].trim();
    const subjectLower = subject.toLowerCase();
    const alreadyIncluded =
      primaryLocation && subjectLower.includes(primaryLocation.toLowerCase());
    if (!alreadyIncluded) {
      return `${subject} in ${location}`;
    }
  }
  return subject;
}

/**
 * Generate query variations to find MORE leads that the primary query
 * missed: directory/listicle phrasings and local-SEO phrasings.
 */
export function generateQueryVariations(
  primaryQuery: string,
  campaign: CampaignQueryInput,
): string[] {
  const variations: string[] = [];
  const subject = coreSubject(resolveSearchSubject(campaign));
  const location = campaign.targetLocation?.trim();
  // Append the location only when it is not already part of the subject
  // ("Accounting Firms in Dubai" + "Dubai, UAE" must NOT become
  // "… in Dubai in Dubai, UAE").
  const primaryLocation = location ? location.split(',')[0].trim() : '';
  const subjectLower = subject.toLowerCase();
  const loc =
    location && primaryLocation && !subjectLower.includes(primaryLocation.toLowerCase())
      ? ` in ${location}`
      : '';

  // Directory/listicle pages ("list of …", "top N …", "best … companies")
  variations.push(`list of ${subject}${loc}`);
  variations.push(`top ${subject}${loc}`);
  variations.push(`best ${subject} companies${loc}`);

  // Local SEO phrasing
  if (location) {
    variations.push(`${subject} near ${location}`);
  }

  return [...new Set(variations)]
    .filter((v) => v.toLowerCase() !== primaryQuery.toLowerCase())
    .slice(0, 3);
}

// ── Keyword-relevance filtering ───────────────────────────────────

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'all', 'any', 'are', 'you',
  'your', 'our', 'their', 'its', 'who', 'that', 'this', 'these', 'those',
  'who', 'what', 'where', 'when', 'how', 'why', 'into', 'onto', 'over',
  'find', 'get', 'best', 'top', 'list', 'leading', 'quality', 'high',
  'low', 'big', 'small', 'new', 'old', 'good', 'great', 'usa', 'uk',
]);

/**
 * Ultra-generic business suffix words. These carry no distinctive
 * targeting signal — "suppliers", "companies", "firms" match every B2B
 * page on the internet — so they are excluded from the match profile.
 * Domain nouns (startups, cafes, bakeries, breweries, accounting) are
 * deliberately KEPT: they are real targeting words.
 */
const ULTRA_GENERIC_WORDS = new Set([
  'company', 'companies', 'firm', 'firms', 'agency', 'agencies',
  'service', 'services', 'provider', 'providers', 'supplier',
  'suppliers', 'seller', 'sellers', 'vendor', 'vendors', 'business',
  'businesses', 'industry', 'industries', 'solution', 'solutions',
  'partner', 'partners', 'distributor', 'distributors', 'wholesaler',
  'wholesalers', 'dealer', 'dealers', 'manufacturer', 'manufacturers',
]);

/** Tokenize a string into lowercase alphanumeric tokens. */
function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
}

/** Very light stemming so plurals/gerunds match: farms≈farm, startups≈startup. */
function stem(token: string): string {
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith('es') && token.length > 4) return token.slice(0, -2);
  if (token.endsWith('s') && !token.endsWith('ss') && token.length > 4) {
    return token.slice(0, -1);
  }
  if (token.endsWith('ing') && token.length > 6) return token.slice(0, -3);
  return token;
}

/**
 * Do two stemmed tokens match? Exact match, or the shorter (≥4 chars) is
 * a prefix of the longer — so "tech"≈"technology", "brew"≈"brewery",
 * "cafe"≈"cafes".
 */
function tokensMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const shorter = a.length < b.length ? a : b;
  const longer = a.length < b.length ? b : a;
  if (shorter.length < 4) return false;
  return longer.startsWith(shorter);
}

/**
 * Build the keyword-relevance profile for a campaign's search subject.
 *
 * headTokens   = the first distinctive tokens — the MAIN keywords the
 *                user actually cares about ("saffron", "bulb")
 * allTokens    = every distinctive token of the subject
 *
 * Location tokens are tracked separately and do NOT count towards
 * relevance on their own: a result that only matches the location
 * ("Some BBQ Joint — Austin, TX" for a "Vegan Bakeries in Austin"
 * campaign) is NOT relevant.
 */
export function buildSubjectProfile(
  subject: string,
  location?: string | null,
): SubjectMatchProfile {
  const locationTokens = new Set(
    tokenize(location || '').map(stem),
  );
  const distinctive: string[] = [];
  for (const token of tokenize(subject)) {
    if (STOPWORDS.has(token)) continue;
    if (ULTRA_GENERIC_WORDS.has(token)) continue;
    if (locationTokens.has(stem(token))) continue;
    const stemmed = stem(token);
    if (!distinctive.includes(stemmed)) distinctive.push(stemmed);
  }
  return {
    headTokens: distinctive.slice(0, 3),
    allTokens: distinctive,
  };
}

/**
 * Score a candidate text against the subject profile.
 * A head-token (main keyword) match is worth 2; any other distinctive
 * subject token is worth 1. The candidate is RELEVANT at score ≥ 2 —
 * i.e. one main keyword match, or two secondary matches.
 */
export function subjectRelevanceScore(
  textParts: string[],
  profile: SubjectMatchProfile,
): number {
  if (profile.headTokens.length === 0) return 2; // no signal → accept (fail-open)
  const textTokens = new Set(textParts.join(' ').toLowerCase().split(/[^a-z0-9]+/).map(stem));
  let score = 0;
  for (const head of profile.headTokens) {
    if ([...textTokens].some((t) => tokensMatch(t, head))) {
      score += 2;
      break; // one head match is sufficient
    }
  }
  if (score === 0 && profile.allTokens.length > profile.headTokens.length) {
    let secondary = 0;
    for (const token of profile.allTokens) {
      if (profile.headTokens.includes(token)) continue;
      if ([...textTokens].some((t) => tokensMatch(t, token))) {
        secondary++;
        if (secondary >= 2) break;
      }
    }
    score += secondary;
  }
  return score;
}

/**
 * Is a web-search result relevant to the campaign's main keywords?
 * Checks the result title + snippet + URL. When the subject yields no
 * distinctive keywords the filter fails OPEN (accepts everything) to
 * preserve the previous behaviour for single-word generic subjects.
 */
export function isRelevantSearchResult(
  result: SearchResultLike,
  profile: SubjectMatchProfile,
): boolean {
  if (profile.headTokens.length === 0) return true;
  return subjectRelevanceScore(
    [result.title, result.snippet || '', result.url],
    profile,
  ) >= 2;
}
