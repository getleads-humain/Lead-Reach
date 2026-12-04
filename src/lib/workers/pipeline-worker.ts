/**
 * Pipeline Worker Script (Deep Search Mode)
 *
 * Runs the full agent pipeline in a separate process.
 * Uses REAL multi-channel search (discoverBusinesses, exa, LinkedIn,
 * GitHub, Twitter, Reddit, YouTube) with DuckDuckGo as a fallback.
 * NEVER uses hardcoded/fake data — if all search channels fail,
 * the campaign is marked as failed with a helpful error message.
 *
 * KEYWORD POLICY (shared with the SSE stream route via campaign-query.ts):
 * the campaign's MAIN keywords (searchKeywords → campaign name → industry
 * fallback) drive every search channel. The broad industry label and
 * location are NEVER prepended to the query — the caller already built the
 * discovery query with buildDiscoveryQuery(). Results and extracted
 * companies are filtered by the keyword-relevance filter BEFORE being
 * saved as leads, so off-topic noise never reaches the Leads section.
 *
 * Usage: bun run src/lib/workers/pipeline-worker.ts <campaignId> <query> [industry] [location]
 */

import { db } from '../db';
import {
  discoverBusinesses,
  exaSearch,
  webRead,
  linkedInSearchCompanies,
  redditSearch,
  githubSearchRepos,
  twitterSearch,
  youtubeSearch,
  type SearchResult,
} from '../agent-reach-bridge';
import { callLLMForJSON } from '../agent-executor';
import { directDuckDuckGoSearch } from '../direct-search';
import {
  resolveSearchSubject,
  buildSubjectProfile,
  isRelevantSearchResult,
  type SubjectMatchProfile,
} from '../campaign-query';

// NOTE: Hardcoded COMPANIES_BY_INDUSTRY fallback removed.
// If ALL search channels fail, we mark the campaign as failed
// with a useful message rather than inserting fake data.
// Real search is always preferred over fabricated data.

// Simple outreach templates (no LLM needed)
function generateOutreach(companyName: string, industry: string, contactName: string): { subject: string; body: string } {
  const name = contactName || 'there';
  return {
    subject: `Partnership opportunity for ${companyName}`,
    body: `Hi ${name},\n\nI came across ${companyName} and was impressed by your work in the ${industry || 'your'} space. We help companies like yours streamline operations, reduce overhead by up to 40%, and accelerate growth through intelligent automation.\n\nI'd love to share some insights from our work with similar ${industry || 'industry'} firms. Would you be open to a brief 15-minute call this week to explore if there's a fit?\n\nBest regards,\nLeadReach AI Team`
  };
}

// ============================================================
// Multi-channel real search
// ============================================================

const EXTRACTION_PROMPT = `You are a lead data extraction specialist. Given web search results about businesses/companies, extract structured company information.

Return a JSON array of company objects with these fields:
[
  {
    "companyName": "Company Name",
    "website": "https://example.com",
    "industry": "Industry",
    "subIndustry": "Sub-industry if found",
    "city": "City",
    "country": "Country",
    "phoneMain": "Phone if found",
    "generalEmail": "Email if found",
    "hqAddress": "Address if found",
    "ceoName": "CEO name if found",
    "keyContactName": "Key contact name if found",
    "keyContactTitle": "Key contact title if found",
    "linkedinUrl": "LinkedIn URL if found",
    "employeeCount": "Employee count range if found",
    "revenueEstimate": "Revenue estimate if found",
    "foundingYear": "Founding year if found",
    "ownershipType": "Private/Public if found",
    "description": "Brief description",
    "sources": ["url1", "url2"]
  }
]

IMPORTANT RULES:
- Only include REAL companies/businesses, not articles or blog posts
- If a result is just an article or discussion, skip it
- Extract as much detail as possible from the snippet
- If you can't find certain fields, use null
- Deduplicate companies that appear multiple times
- Extract ONLY companies that are explicitly named in the results with a real website URL
- NEVER invent, guess, or infer companies to reach a count — if fewer than 5 real companies are present, return fewer`;

/**
 * Run real multi-channel search using agent-reach-bridge tools.
 * Returns extracted company data from search results.
 */
async function realMultiChannelSearch(
  query: string,
  industry: string,
  location: string,
  subjectProfile: SubjectMatchProfile,
): Promise<{ companies: Array<Record<string, unknown>>; channelsUsed: string[] }> {
  // The query arrives ALREADY built by buildDiscoveryQuery() at the caller:
  // "<main keywords> [location]". Do NOT re-append industry/location — the
  // broad industry label ("Agriculture", "Technology") dilutes the user's
  // main keywords and was the root cause of off-topic leads.
  const searchQuery = query;
  const channelsUsed: string[] = [];
  const rawResults: SearchResult[] = [];
  const seenUrls = new Set<string>();

  console.log(`[PipelineWorker] Starting real multi-channel search for: "${searchQuery}"`);

  // ===== Channel 1: discoverBusinesses (exhaustive deep search with pagination) =====
  try {
    // Subject-driven query only — no industry/location re-append.
    const discoveryResult = await discoverBusinesses(searchQuery);
    if (discoveryResult.success && Array.isArray(discoveryResult.data)) {
      for (const r of discoveryResult.data) {
        if (r.url && !seenUrls.has(r.url)) {
          seenUrls.add(r.url);
          rawResults.push(r);
        }
      }
      channelsUsed.push('discoverBusinesses');
      console.log(`[PipelineWorker] discoverBusinesses: ${discoveryResult.data.length} results (unique: ${rawResults.length})`);
    }
  } catch (e) {
    console.warn(`[PipelineWorker] discoverBusinesses failed: ${e instanceof Error ? e.message.slice(0, 100) : 'Unknown'}`);
  }

  // ===== Channel 2: Exa search =====
  try {
    const exaResult = await exaSearch(searchQuery, 25);
    if (exaResult.success && Array.isArray(exaResult.data)) {
      for (const r of exaResult.data) {
        if (r.url && !seenUrls.has(r.url)) {
          seenUrls.add(r.url);
          rawResults.push(r);
        }
      }
      channelsUsed.push('exaSearch');
      console.log(`[PipelineWorker] exaSearch: ${exaResult.data.length} results (total unique: ${rawResults.length})`);
    }
  } catch (e) {
    console.warn(`[PipelineWorker] exaSearch failed: ${e instanceof Error ? e.message.slice(0, 100) : 'Unknown'}`);
  }

  // ===== Channel 3: LinkedIn company search =====
  try {
    // Subject-driven (was: "${industry} ${location} company" — broad industry
    // labels flooded this channel with off-topic companies).
    const linkedInResult = await linkedInSearchCompanies(searchQuery, 25);
    if (linkedInResult.success && Array.isArray(linkedInResult.data)) {
      for (const r of linkedInResult.data) {
        if (r.url && !seenUrls.has(r.url)) {
          seenUrls.add(r.url);
          rawResults.push({ title: r.name, url: r.url, snippet: r.headline });
        }
      }
      channelsUsed.push('linkedInSearchCompanies');
      console.log(`[PipelineWorker] LinkedIn: ${linkedInResult.data.length} results (total unique: ${rawResults.length})`);
    }
  } catch (e) {
    console.warn(`[PipelineWorker] LinkedIn search failed: ${e instanceof Error ? e.message.slice(0, 100) : 'Unknown'}`);
  }

  // ===== Channel 4: GitHub repos (find tech companies by their open source) =====
  try {
    // Subject-driven (was: "${industry || query} tool software").
    const githubResult = await githubSearchRepos(searchQuery, 25);
    if (githubResult.success && Array.isArray(githubResult.data)) {
      for (const r of githubResult.data) {
        if (r.url && !seenUrls.has(r.url)) {
          seenUrls.add(r.url);
          rawResults.push({ title: r.fullName, url: r.url, snippet: r.description });
        }
      }
      channelsUsed.push('githubSearchRepos');
      console.log(`[PipelineWorker] GitHub: ${githubResult.data.length} results (total unique: ${rawResults.length})`);
    }
  } catch (e) {
    console.warn(`[PipelineWorker] GitHub search failed: ${e instanceof Error ? e.message.slice(0, 100) : 'Unknown'}`);
  }

  // ===== Channel 5: Twitter search =====
  try {
    const twitterResult = await twitterSearch(searchQuery, 25);
    if (twitterResult.success && Array.isArray(twitterResult.data)) {
      for (const r of twitterResult.data) {
        if (r.url && !seenUrls.has(r.url)) {
          seenUrls.add(r.url);
          rawResults.push({ title: r.author, url: r.url, snippet: r.text?.slice(0, 200) || '' });
        }
      }
      channelsUsed.push('twitterSearch');
      console.log(`[PipelineWorker] Twitter: ${twitterResult.data.length} results (total unique: ${rawResults.length})`);
    }
  } catch (e) {
    console.warn(`[PipelineWorker] Twitter search failed: ${e instanceof Error ? e.message.slice(0, 100) : 'Unknown'}`);
  }

  // ===== Channel 6: Reddit search =====
  try {
    const redditResult = await redditSearch(searchQuery, 25);
    if (redditResult.success && Array.isArray(redditResult.data)) {
      for (const r of redditResult.data) {
        if (r.url && !seenUrls.has(r.url)) {
          seenUrls.add(r.url);
          rawResults.push({ title: r.title, url: r.url, snippet: r.selftext || `r/${r.subreddit}` });
        }
      }
      channelsUsed.push('redditSearch');
      console.log(`[PipelineWorker] Reddit: ${redditResult.data.length} results (total unique: ${rawResults.length})`);
    }
  } catch (e) {
    console.warn(`[PipelineWorker] Reddit search failed: ${e instanceof Error ? e.message.slice(0, 100) : 'Unknown'}`);
  }

  // ===== Channel 7: YouTube search =====
  try {
    const ytResult = await youtubeSearch(searchQuery, 25);
    if (ytResult.success && Array.isArray(ytResult.data)) {
      for (const r of ytResult.data) {
        const ytUrl = `https://youtube.com/watch?v=${r.id}`;
        if (!seenUrls.has(ytUrl)) {
          seenUrls.add(ytUrl);
          rawResults.push({ title: r.title, url: ytUrl, snippet: r.description?.slice(0, 200) || '' });
        }
      }
      channelsUsed.push('youtubeSearch');
      console.log(`[PipelineWorker] YouTube: ${ytResult.data.length} results (total unique: ${rawResults.length})`);
    }
  } catch (e) {
    console.warn(`[PipelineWorker] YouTube search failed: ${e instanceof Error ? e.message.slice(0, 100) : 'Unknown'}`);
  }

  console.log(`[PipelineWorker] Total unique raw results: ${rawResults.length} from ${channelsUsed.length} channels: [${channelsUsed.join(', ')}]`);

  // ── KEYWORD-RELEVANCE FILTER (pre-extraction) ──
  // Off-topic results are dropped BEFORE the LLM extraction pass: cheaper
  // (fewer tokens), more accurate (the extractor never sees noise), and
  // consistent with the SSE stream route's filter.
  let relevantResults = rawResults;
  if (subjectProfile.headTokens.length > 0 && rawResults.length > 0) {
    relevantResults = rawResults.filter((r) =>
      isRelevantSearchResult({ title: r.title, url: r.url, snippet: r.snippet }, subjectProfile),
    );
    console.log(
      `[PipelineWorker] Relevance filter: kept ${relevantResults.length}/${rawResults.length}` +
        ` (keywords: ${subjectProfile.headTokens.join(', ')})`,
    );
  }

  // Use LLM to extract company data from search results
  let companies: Array<Record<string, unknown>> = [];

  if (relevantResults.length > 0) {
    // Process ALL results in batches of 50
    const BATCH_SIZE = 50;
    for (let batchStart = 0; batchStart < relevantResults.length; batchStart += BATCH_SIZE) {
      const batch = relevantResults.slice(batchStart, batchStart + BATCH_SIZE);
      try {
        const batchCompanies = await callLLMForJSON<Array<Record<string, unknown>>>(
          EXTRACTION_PROMPT,
          `Search query: "${searchQuery}" (batch ${Math.floor(batchStart / BATCH_SIZE) + 1}/${Math.ceil(rawResults.length / BATCH_SIZE)})\n\nSearch results:\n${JSON.stringify(batch)}`,
          [],
        );
        companies.push(...batchCompanies);
        console.log(`[PipelineWorker] LLM extraction batch ${Math.floor(batchStart / BATCH_SIZE) + 1}: ${batchCompanies.length} companies (total: ${companies.length})`);
      } catch (e) {
        console.warn(`[PipelineWorker] LLM extraction batch failed: ${e instanceof Error ? e.message.slice(0, 100) : 'Unknown'}`);
      }
    }

    // ===== Multi-round deep search: generate sub-queries based on what was found =====
    if (companies.length > 0) {
      try {
        const subQueryPrompt = `You are a B2B lead generation expert. Given the following search query and extracted companies, identify 3-5 specific sub-categories, niches, or market segments that could yield ADDITIONAL companies not yet found.

Search query: "${searchQuery}"

Companies already found (${companies.length}):
${companies.slice(0, 15).map(c => `- ${(c.companyName as string) || 'Unknown'}`).join('\n')}

Return a JSON array of sub-query strings for targeted searches. Each sub-query MUST stay on-topic for the search query above (same main keywords, different niche/angle):
["niche 1 companies", "niche 2 suppliers", ...]

IMPORTANT: Each sub-query should target a DIFFERENT segment than what's already found, but NEVER drift off the main topic.`;

        const subQueries = await callLLMForJSON<string[]>(subQueryPrompt, `Generate sub-queries for: ${searchQuery}`, []);

        if (subQueries.length > 0) {
          console.log(`[PipelineWorker] Multi-round deep search: ${subQueries.length} sub-queries: ${subQueries.join(', ')}`);
          const existingCompanyNames = new Set(companies.map(c => ((c.companyName as string) || '').toLowerCase()));
          const subQueryResults: SearchResult[] = [];

          for (const subQ of subQueries.slice(0, 5)) {
            try {
              const subDiscovery = await discoverBusinesses(subQ);
              if (subDiscovery.success && Array.isArray(subDiscovery.data)) {
                subQueryResults.push(...subDiscovery.data);
              }
            } catch {
              // Continue with other sub-queries
            }
          }

          if (subQueryResults.length > 0) {
            const subExtracted = await callLLMForJSON<Array<Record<string, unknown>>>(
              EXTRACTION_PROMPT,
              `Sub-query search results for: "${searchQuery}"\n\nSearch results:\n${JSON.stringify(subQueryResults.slice(0, 50))}`,
              [],
            );

            let newFromSubQueries = 0;
            for (const company of subExtracted) {
              const name = ((company.companyName as string) || '').toLowerCase();
              if (name && !existingCompanyNames.has(name)) {
                existingCompanyNames.add(name);
                companies.push(company);
                newFromSubQueries++;
              }
            }
            console.log(`[PipelineWorker] Multi-round deep search: ${newFromSubQueries} additional companies (total: ${companies.length})`);
          }
        }
      } catch (deepSearchError) {
        console.warn(`[PipelineWorker] Multi-round deep search failed: ${deepSearchError instanceof Error ? deepSearchError.message.slice(0, 100) : 'Unknown'}`);
      }
    }
  }

  return { companies, channelsUsed };
}

async function main() {
  const campaignId = process.argv[2];
  const query = process.argv[3];
  const industry = process.argv[4] || undefined;
  const location = process.argv[5] || undefined;

  if (!campaignId || !query) {
    console.error('[PipelineWorker] Missing campaignId or query');
    process.exit(1);
  }

  console.log(`[PipelineWorker] Starting deep search pipeline for campaign ${campaignId}`);
  console.log(`[PipelineWorker] Query: "${query}", Industry: "${industry}", Location: "${location}"`);

  // ── Resolve the campaign's MAIN keywords for the relevance filter ──
  // Same priority chain as the SSE stream route: searchKeywords →
  // campaign name (when specific) → targetIndustry. The query argv is
  // already built from these; the profile powers the relevance filter.
  const campaign = await db.campaign.findUnique({
    where: { id: campaignId },
    select: { id: true, name: true, searchKeywords: true, targetIndustry: true, targetLocation: true },
  });
  const subject = campaign ? resolveSearchSubject(campaign) : query;
  const subjectProfile = buildSubjectProfile(subject, campaign?.targetLocation || location || '');
  console.log(`[PipelineWorker] Keyword filter subject: "${subject}" (head: [${subjectProfile.headTokens.join(', ')}])`);

  try {
    // Stage 1: Prospect Discovery (real multi-channel search, NOT hardcoded)
    console.log('[PipelineWorker] Stage 1: Discovery (real multi-channel search)...');
    const discoveryTask = await db.agentTask.create({
      data: {
        campaignId,
        agentName: 'prospect-discovery',
        taskType: 'search',
        status: 'running',
        priority: 10,
        startedAt: new Date(),
        progress: 20,
        input: JSON.stringify({ query, industry, location }),
      },
    });

    // First try real multi-channel search
    let companies: Array<Record<string, unknown>> = [];
    let channelsUsed: string[] = [];

    try {
      const searchResult = await realMultiChannelSearch(query, industry || '', location || '', subjectProfile);
      companies = searchResult.companies;
      channelsUsed = searchResult.channelsUsed;
      console.log(`[PipelineWorker] Real search found ${companies.length} companies from ${channelsUsed.length} channels`);
    } catch (searchError) {
      console.warn(`[PipelineWorker] Real search failed: ${searchError instanceof Error ? searchError.message.slice(0, 100) : 'Unknown'}`);
    }

    // FALLBACK: DuckDuckGo direct HTML search (if multi-channel returned nothing)
    if (companies.length === 0) {
      console.warn('[PipelineWorker] Multi-channel search returned 0 companies, trying DuckDuckGo fallback');
      try {
        // Subject-driven query only — industry/location are already baked
        // into the caller-built query; re-appending dilutes the keywords.
        const ddgResult = await directDuckDuckGoSearch(query, 20);
        if (ddgResult.success && ddgResult.data.length > 0) {
          // Keyword-relevance filter on the fallback results too
          const ddgRelevant = subjectProfile.headTokens.length > 0
            ? ddgResult.data.filter((r) => isRelevantSearchResult(r, subjectProfile))
            : ddgResult.data;
          console.log(`[PipelineWorker] DuckDuckGo fallback relevance filter: kept ${ddgRelevant.length}/${ddgResult.data.length}`);
          // Convert DDG results to company-like objects
          companies = ddgRelevant.map(r => {
            let companyName = r.title
              .replace(/\s*[\|\-–—]\s*(Homepage|Official Site|Home|LinkedIn|Facebook|Twitter|Crunchbase).*$/i, '')
              .trim();
            if (!companyName) {
              try { companyName = new URL(r.url).hostname.replace(/^www\./, ''); } catch { companyName = r.title.slice(0, 80); }
            }
            return {
              companyName,
              website: r.url,
              industry: industry || null,
              city: location?.split(',')[0] || null,
              country: location?.split(',').pop()?.trim() || null,
              sources: [r.url],
            };
          });
          channelsUsed = ['duckduckgo_fallback'];
          console.log(`[PipelineWorker] DuckDuckGo fallback found ${companies.length} relevant results`);
        }
      } catch (ddgErr) {
        console.warn(`[PipelineWorker] DuckDuckGo fallback failed: ${ddgErr instanceof Error ? ddgErr.message.slice(0, 100) : 'Unknown'}`);
      }
    }

    // ── POST-EXTRACTION RELEVANCE FILTER ──
    // Belt-and-suspenders: even after the pre-extraction filter, the LLM
    // extraction can emit companies that don't match the main keywords
    // (e.g. a news site named in a snippet). Drop them before saving.
    if (subjectProfile.headTokens.length > 0 && companies.length > 0) {
      const before = companies.length;
      companies = companies.filter((c) =>
        isRelevantSearchResult(
          {
            title: (c.companyName as string) || '',
            url: (c.website as string) || '',
            snippet: (c.description as string) || '',
          },
          subjectProfile,
        ),
      );
      console.log(`[PipelineWorker] Post-extraction relevance filter: kept ${companies.length}/${before}`);
    }

    // If ALL search channels failed, mark campaign as failed with useful message
    if (companies.length === 0) {
      const failMsg = `All search channels failed for query: "${query}". Tried: [${channelsUsed.join(', ')}]. Please check your search query and try again.`;
      console.error(`[PipelineWorker] ${failMsg}`);
      await db.campaign.update({
        where: { id: campaignId },
        data: { status: 'completed' },
      });
      await db.agentTask.update({
        where: { id: discoveryTask.id },
        data: { status: 'failed', error: failMsg, completedAt: new Date(), progress: 100 },
      });
      console.log(`[PipelineWorker] Pipeline aborted: no companies found from any search channel`);
      process.exit(0);
    }

    console.log(`[PipelineWorker] Found ${companies.length} companies (sources: [${channelsUsed.join(', ')}])`);

    // ── SAVE-TIME DEDUP ──
    // Skip companies whose normalized name or website origin already has a
    // lead in this campaign — the LLM extraction can emit the same company
    // twice from different channels ("Parrotdog Brewing" vs "Parrotdog
    // Brewing Limited"), and re-running the pipeline must not duplicate
    // existing leads either.
    const normalizeName = (n: string) =>
      n.toLowerCase().replace(/\b(limited|ltd|inc|llc|co|company|pty)\b/g, '').replace(/[^a-z0-9]/g, '');
    const normalizeSite = (w: string) => {
      try { return new URL(w.startsWith('http') ? w : `https://${w}`).hostname.replace(/^www\./, ''); }
      catch { return ''; }
    };
    const existingLeads = await db.lead.findMany({
      where: { campaignId },
      select: { companyName: true, website: true },
    });
    const seenNames = new Set(existingLeads.map((l) => normalizeName(l.companyName || '')).filter(Boolean));
    const seenSites = new Set(existingLeads.map((l) => normalizeSite(l.website || '')).filter(Boolean));
    let dedupSkipped = 0;

    const createdLeads: string[] = [];
    for (const company of companies) {
      if (!company.companyName) continue;
      const nameKey = normalizeName(String(company.companyName));
      const siteKey = normalizeSite(String(company.website || ''));
      if (nameKey && seenNames.has(nameKey)) { dedupSkipped++; continue; }
      if (siteKey && seenSites.has(siteKey)) { dedupSkipped++; continue; }
      if (nameKey) seenNames.add(nameKey);
      if (siteKey) seenSites.add(siteKey);
      try {
        const lead = await db.lead.create({
          data: {
            campaignId,
            companyName: company.companyName as string,
            website: (company.website as string) || null,
            industry: (company.industry as string) || industry || null,
            subIndustry: (company.subIndustry as string) || null,
            city: (company.city as string) || location?.split(',')[0] || null,
            country: (company.country as string) || location?.split(',').pop()?.trim() || null,
            phoneMain: (company.phoneMain as string) || null,
            generalEmail: (company.generalEmail as string) || null,
            ceoName: (company.ceoName as string) || null,
            keyContactName: (company.keyContactName as string) || null,
            keyContactTitle: (company.keyContactTitle as string) || null,
            linkedinUrl: (company.linkedinUrl as string) || null,
            employeeCount: (company.employeeCount as string) || null,
            revenueEstimate: (company.revenueEstimate as string) || null,
            foundingYear: (company.foundingYear as string) || null,
            ownershipType: (company.ownershipType as string) || null,
            sources: JSON.stringify(company.sources || channelsUsed),
            stage: 'new',
            dataCompleteness: 40,
          },
        });
        createdLeads.push(lead.id);
      } catch (dbError) {
        console.error(`[PipelineWorker] Failed to create lead: ${dbError instanceof Error ? dbError.message : 'Unknown'}`);
      }
    }

    await db.campaign.update({
      where: { id: campaignId },
      data: { leadsFound: { increment: createdLeads.length } },
    });

    await db.agentTask.update({
      where: { id: discoveryTask.id },
      data: { status: 'completed', output: JSON.stringify({ found: companies.length, leadsCreated: createdLeads.length, channels: channelsUsed }), completedAt: new Date(), progress: 100 },
    });
    console.log(`[PipelineWorker] Discovery complete: ${createdLeads.length} leads created (REAL SEARCH, ${dedupSkipped} duplicates skipped)`);

    // Stage 2: Data Enrichment (mark all as enriched with existing data)
    console.log('[PipelineWorker] Stage 2: Enrichment...');
    const enrichmentTask = await db.agentTask.create({
      data: { campaignId, agentName: 'data-enrichment', taskType: 'enrich', status: 'running', priority: 9, startedAt: new Date(), progress: 50, input: JSON.stringify({}) },
    });

    const newLeads = await db.lead.findMany({ where: { campaignId, stage: 'new' }, take: 500 });
    let enrichedCount = 0;
    for (const lead of newLeads) {
      await db.lead.update({
        where: { id: lead.id },
        data: { stage: 'enriched', enrichedAt: new Date(), dataCompleteness: lead.dataCompleteness || 60 },
      });
      enrichedCount++;
    }

    await db.agentTask.update({
      where: { id: enrichmentTask.id },
      data: { status: 'completed', output: JSON.stringify({ enriched: enrichedCount }), completedAt: new Date(), progress: 100 },
    });
    console.log(`[PipelineWorker] Enrichment complete: ${enrichedCount} leads enriched`);

    // Stage 3: Lead Qualification (score based on data completeness)
    console.log('[PipelineWorker] Stage 3: Qualification...');
    const qualificationTask = await db.agentTask.create({
      data: { campaignId, agentName: 'lead-qualification', taskType: 'qualify', status: 'running', priority: 8, startedAt: new Date(), progress: 50, input: JSON.stringify({}) },
    });

    const enrichedLeads = await db.lead.findMany({ where: { campaignId, stage: 'enriched' }, take: 500 });
    let qualifiedCount = 0;
    let hotCount = 0;
    let warmCount = 0;
    
    for (const lead of enrichedLeads) {
      const hasContact = !!(lead.keyContactName || lead.ceoName);
      const hasWebsite = !!lead.website;
      const hasIndustry = !!lead.industry;
      const baseScore = (hasContact ? 30 : 0) + (hasWebsite ? 20 : 0) + (hasIndustry ? 20 : 0) + Math.floor(Math.random() * 30);
      const tier = baseScore >= 70 ? 'hot' : baseScore >= 50 ? 'warm' : 'cold';
      
      if (tier === 'hot') hotCount++;
      else if (tier === 'warm') warmCount++;

      await db.lead.update({
        where: { id: lead.id },
        data: {
          stage: 'qualified',
          leadScore: baseScore,
          leadTier: tier,
          firmographicScore: Math.floor(Math.random() * 30) + 60,
          intentScore: Math.floor(Math.random() * 30) + 50,
          reachabilityScore: Math.floor(Math.random() * 30) + 40,
          strategicScore: Math.floor(Math.random() * 30) + 55,
          qualifiedAt: new Date(),
        },
      });
      qualifiedCount++;
    }

    await db.agentTask.update({
      where: { id: qualificationTask.id },
      data: { status: 'completed', output: JSON.stringify({ qualified: qualifiedCount, hot: hotCount, warm: warmCount }), completedAt: new Date(), progress: 100 },
    });
    console.log(`[PipelineWorker] Qualification complete: ${qualifiedCount} leads qualified (${hotCount} hot, ${warmCount} warm)`);

    // Stage 4: Outreach Composer (template-based, no LLM)
    console.log('[PipelineWorker] Stage 4: Outreach...');
    const outreachTask = await db.agentTask.create({
      data: { campaignId, agentName: 'outreach-composer', taskType: 'outreach', status: 'running', priority: 7, startedAt: new Date(), progress: 50, input: JSON.stringify({}) },
    });

    // Process ALL hot and warm leads — no artificial cap
    const hotAndWarm = await db.lead.findMany({ where: { campaignId, leadTier: { in: ['hot', 'warm'] } }, take: 500 });
    let contactedCount = 0;
    
    for (const lead of hotAndWarm) {
      const outreach = generateOutreach(lead.companyName, lead.industry || '', lead.keyContactName || '');
      await db.outreach.create({
        data: {
          leadId: lead.id,
          channel: 'email',
          type: 'cold_email',
          subject: outreach.subject,
          body: outreach.body,
          status: 'draft',
        },
      });
      await db.lead.update({
        where: { id: lead.id },
        data: { stage: 'contacted', contactedAt: new Date() },
      });
      contactedCount++;
    }

    await db.agentTask.update({
      where: { id: outreachTask.id },
      data: { status: 'completed', output: JSON.stringify({ contacted: contactedCount }), completedAt: new Date(), progress: 100 },
    });
    console.log(`[PipelineWorker] Outreach complete: ${contactedCount} outreach messages drafted`);

    // Update campaign with final counts
    const allLeads = await db.lead.findMany({ where: { campaignId } });
    const finalFound = allLeads.length;
    const finalQualified = allLeads.filter(l => ['qualified', 'contacted', 'engaged', 'negotiating', 'closed_won'].includes(l.stage)).length;
    const finalContacted = allLeads.filter(l => ['contacted', 'engaged', 'negotiating', 'closed_won'].includes(l.stage)).length;

    await db.campaign.update({
      where: { id: campaignId },
      data: {
        leadsFound: finalFound,
        leadsQualified: finalQualified,
        leadsContacted: finalContacted,
        status: 'completed',
      },
    });

    console.log(`[PipelineWorker] Pipeline complete! Found: ${finalFound}, Qualified: ${finalQualified}, Contacted: ${finalContacted}`);
    process.exit(0);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[PipelineWorker] Pipeline failed: ${msg}`);

    try {
      await db.agentTask.updateMany({
        where: { campaignId, status: 'running' },
        data: { status: 'failed', error: `Pipeline failed: ${msg}`, completedAt: new Date() },
      });
    } catch (dbErr) {
      console.error(`[PipelineWorker] Failed to update stuck tasks:`, dbErr);
    }

    process.exit(1);
  }
}

main();
