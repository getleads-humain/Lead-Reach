/**
 * Lead Vector Search & Similarity Engine — LeadReach
 * ==================================================
 *
 * Inspired by Relevance AI's vectorhub and Knowledge patterns.
 * Enables semantic lead matching, lookalike account discovery,
 * and intelligent lead deduplication using vector embeddings.
 *
 * Capabilities:
 *   - Find similar leads based on company profile
 *   - Discover lookalike accounts from best customers
 *   - Semantic search across lead database
 *   - Duplicate detection across data sources
 */

import { db } from '@/lib/db';
import { embedText } from '@/lib/knowledge/embeddings';

// ============================================================
// Types
// ============================================================

export interface SimilarLeadResult {
  leadId: string;
  companyName: string;
  industry: string | null;
  employeeCount: string | null;
  revenueEstimate: string | null;
  country: string | null;
  leadScore: number;
  leadTier: string;
  stage: string;
  similarity: number; // 0-1
}

export interface LookalikeProfile {
  targetIndustries: string[];
  targetEmployeeRanges: string[];
  targetRevenueRanges: string[];
  targetCountries: string[];
  targetTechStack: string[];
  icpDescription: string;
}

// ============================================================
// Lead text serialization for embedding
// ============================================================

function leadToText(lead: Record<string, any>): string {
  const parts = [
    lead.companyName || '',
    lead.industry || '',
    lead.subIndustry || '',
    lead.employeeCount || '',
    lead.revenueEstimate || '',
    lead.country || '',
    lead.city || '',
    lead.techStack || '',
    lead.ownershipType || '',
    lead.stage || '',
    lead.leadTier || '',
    lead.keyContactTitle || '',
  ].filter(Boolean);

  return parts.join(' | ');
}

// ============================================================
// Find similar leads using vector embeddings
// ============================================================

/**
 * Find leads that are semantically similar to a given lead.
 * Uses embedding similarity to identify lookalike accounts.
 */
export async function findSimilarLeads(
  leadId: string,
  limit: number = 10,
  minSimilarity: number = 0.5,
): Promise<SimilarLeadResult[]> {
  try {
    const lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) return [];

    // Create embedding for the target lead
    const targetText = leadToText(lead);
    const targetEmbedding = await embedText(targetText);

    if (!targetEmbedding || targetEmbedding.length === 0) {
      // Fallback to keyword-based matching if embeddings are unavailable
      return await findSimilarLeadsByKeywords(lead, limit);
    }

    // Get candidate leads (exclude the target)
    const candidates = await db.lead.findMany({
      where: { id: { not: leadId } },
      take: 200,
      orderBy: { leadScore: 'desc' },
    });

    const results: SimilarLeadResult[] = [];

    for (const candidate of candidates) {
      try {
        const candidateText = leadToText(candidate);
        const candidateEmbedding = await embedText(candidateText);

        if (candidateEmbedding && candidateEmbedding.length > 0) {
          const similarity = cosineSimilarity(targetEmbedding, candidateEmbedding);
          if (similarity >= minSimilarity) {
            results.push({
              leadId: candidate.id,
              companyName: candidate.companyName,
              industry: candidate.industry,
              employeeCount: candidate.employeeCount,
              revenueEstimate: candidate.revenueEstimate,
              country: candidate.country,
              leadScore: candidate.leadScore,
              leadTier: candidate.leadTier,
              stage: candidate.stage,
              similarity: Math.round(similarity * 100) / 100,
            });
          }
        }
      } catch {
        // Skip candidate on embedding error
      }
    }

    const embedded = results
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit);

    // Embedding path can silently produce 0 matches (e.g. all candidate
    // embeddings failed) — degrade to attribute matching instead of [].
    if (embedded.length === 0) {
      return await findSimilarLeadsByKeywords(lead, limit);
    }
    return embedded;
  } catch (error) {
    console.error('[vector-search] findSimilarLeads failed:', error);
    // Only fall back when we actually have a lead record to match against
    try {
      const target = await db.lead.findUnique({ where: { id: leadId } });
      if (target) return await findSimilarLeadsByKeywords(target as unknown as Record<string, any>, limit);
    } catch { /* fallthrough */ }
    return [];
  }
}

// ============================================================
// Keyword-based similarity fallback
// ============================================================

/**
 * Deterministic attribute-based similarity — the fallback when the
 * embedding service is unavailable. Previously this was a stub that
 * returned [], so /api/leads/similar always came back empty.
 *
 * Weights favour the attributes that define a lookalike account:
 * same industry and sub-industry, same region (country > city),
 * similar headcount band, similar revenue band, same ownership type.
 */
async function findSimilarLeadsByKeywords(
  lead: Record<string, any>,
  limit: number,
): Promise<SimilarLeadResult[]> {
  try {
    const candidates = await db.lead.findMany({
      where: {
        id: { not: lead.id },
        // At minimum share the industry (when the target has one) so the
        // fallback never returns completely unrelated companies.
        ...(lead.industry ? { industry: lead.industry } : {}),
      },
      take: 500,
      orderBy: { leadScore: 'desc' },
    });

    const sizeBand = (v: string | null | undefined): number => {
      if (!v) return -1;
      const n = parseInt(String(v).replace(/[^0-9]/g, ''), 10);
      if (!Number.isFinite(n) || n === 0) return -1;
      if (n < 50) return 0;
      if (n < 200) return 1;
      if (n < 1000) return 2;
      if (n < 5000) return 3;
      return 4;
    };
    const revenueBand = (v: string | null | undefined): number => {
      if (!v) return -1;
      const m = String(v).match(/([\d.]+)\s*([MK]|Billion|Million)/i);
      if (!m) return -1;
      const n = parseFloat(m[1]);
      if (!Number.isFinite(n)) return -1;
      const millions = /b/i.test(m[2]) ? n * 1000 : n;
      if (millions < 10) return 0;
      if (millions < 100) return 1;
      if (millions < 500) return 2;
      return 3;
    };

    const targetSize = sizeBand(lead.employeeCount);
    const targetRevenue = revenueBand(lead.revenueEstimate);

    const results: SimilarLeadResult[] = [];
    for (const candidate of candidates) {
      let score = 0;
      if (lead.subIndustry && candidate.subIndustry && lead.subIndustry === candidate.subIndustry) score += 0.3;
      if (lead.country && candidate.country && lead.country === candidate.country) score += 0.25;
      if (lead.city && candidate.city && lead.city === candidate.city) score += 0.15;
      const cSize = sizeBand(candidate.employeeCount);
      if (targetSize >= 0 && cSize >= 0 && Math.abs(targetSize - cSize) === 0) score += 0.2;
      else if (targetSize >= 0 && cSize >= 0 && Math.abs(targetSize - cSize) === 1) score += 0.1;
      const cRevenue = revenueBand(candidate.revenueEstimate);
      if (targetRevenue >= 0 && cRevenue >= 0 && targetRevenue === cRevenue) score += 0.15;
      else if (targetRevenue >= 0 && cRevenue >= 0 && Math.abs(targetRevenue - cRevenue) === 1) score += 0.07;
      if (lead.ownershipType && candidate.ownershipType && lead.ownershipType === candidate.ownershipType) score += 0.05;

      if (score > 0) {
        results.push({
          leadId: candidate.id,
          companyName: candidate.companyName,
          industry: candidate.industry,
          employeeCount: candidate.employeeCount,
          revenueEstimate: candidate.revenueEstimate,
          country: candidate.country,
          leadScore: candidate.leadScore,
          leadTier: candidate.leadTier,
          stage: candidate.stage,
          similarity: Math.round(Math.min(score, 1) * 100) / 100,
        });
      }
    }

    return results
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit);
  } catch (error) {
    console.error('[vector-search] keyword fallback failed:', error);
    return [];
  }
}

// ============================================================
// Build ICP (Ideal Customer Profile) from top leads
// ============================================================

/**
 * Analyze the top-performing leads to build an ICP profile.
 * Inspired by Relevance AI's Knowledge system for structured data extraction.
 */
export async function buildICPFromTopLeads(
  campaignId?: string,
  minScore: number = 70,
): Promise<LookalikeProfile> {
  try {
    const where: Record<string, unknown> = {
      leadScore: { gte: minScore },
      stage: { not: { in: ['closed_lost', 'new'] } },
    };
    if (campaignId) where.campaignId = campaignId;

    const topLeads = await db.lead.findMany({
      where,
      take: 50,
      orderBy: { leadScore: 'desc' },
    });

    if (topLeads.length === 0) {
      return {
        targetIndustries: ['Technology', 'Finance', 'Healthcare'],
        targetEmployeeRanges: ['51-200', '201-500'],
        targetRevenueRanges: ['$25M-$100M', '$100M-$500M'],
        targetCountries: ['US', 'UK', 'CA', 'AU'],
        targetTechStack: ['Salesforce', 'HubSpot', 'AWS'],
        icpDescription: 'Mid-market technology companies with established sales teams looking to optimize their pipeline.',
      };
    }

    // Aggregate patterns
    const industryCount: Record<string, number> = {};
    const employeeCount: Record<string, number> = {};
    const revenueCount: Record<string, number> = {};
    const countryCount: Record<string, number> = {};
    const techCount: Record<string, number> = {};

    for (const lead of topLeads) {
      if (lead.industry) industryCount[lead.industry] = (industryCount[lead.industry] || 0) + 1;
      if (lead.employeeCount) employeeCount[lead.employeeCount] = (employeeCount[lead.employeeCount] || 0) + 1;
      if (lead.revenueEstimate) revenueCount[lead.revenueEstimate] = (revenueCount[lead.revenueEstimate] || 0) + 1;
      if (lead.country) countryCount[lead.country] = (countryCount[lead.country] || 0) + 1;
      if (lead.techStack) {
        for (const tech of String(lead.techStack).split(/[,\s]+/).filter(Boolean)) {
          techCount[tech] = (techCount[tech] || 0) + 1;
        }
      }
    }

    const topIndustries = Object.entries(industryCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k);
    const topEmployees = Object.entries(employeeCount).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
    const topRevenue = Object.entries(revenueCount).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
    const topCountries = Object.entries(countryCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k);
    const topTech = Object.entries(techCount).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => k);

    const icpDescription = topIndustries.length > 0
      ? `${topIndustries[0]} companies${topEmployees.length > 0 ? ` with ${topEmployees[0]} employees` : ''}${topRevenue.length > 0 ? ` and ${topRevenue[0]} revenue` : ''}${topCountries.length > 0 ? `, primarily based in ${topCountries[0]}` : ''}. These organizations typically use ${topTech.slice(0, 3).join(', ')} and show strong demand for sales pipeline optimization.`
      : 'Mid-market companies with established sales teams looking to optimize their pipeline.';

    return {
      targetIndustries: topIndustries,
      targetEmployeeRanges: topEmployees,
      targetRevenueRanges: topRevenue,
      targetCountries: topCountries,
      targetTechStack: topTech,
      icpDescription,
    };
  } catch (error) {
    console.error('[vector-search] buildICPFromTopLeads failed:', error);
    return {
      targetIndustries: ['Technology', 'Finance', 'Healthcare'],
      targetEmployeeRanges: ['51-200', '201-500'],
      targetRevenueRanges: ['$25M-$100M', '$100M-$500M'],
      targetCountries: ['US', 'UK', 'CA'],
      targetTechStack: ['Salesforce', 'HubSpot', 'AWS'],
      icpDescription: 'Mid-market technology companies with established sales teams.',
    };
  }
}

// ============================================================
// Batch enrichment (inspired by Relevance AI's ai-transform)
// ============================================================

/**
 * Enrich multiple leads in batch using the orchestrator pipeline.
 * Inspired by Relevance AI's bulk chain workflow (ai-transform).
 */
export async function batchEnrichLeads(
  leadIds: string[],
  capabilities?: string[],
  onProgress?: (completed: number, total: number, leadId: string) => void,
): Promise<{
  completed: number;
  failed: number;
  results: Array<{ leadId: string; status: string; fieldsEnriched: string[] }>;
}> {
  const results: Array<{ leadId: string; status: string; fieldsEnriched: string[] }> = [];
  let completed = 0;
  let failed = 0;
  const total = leadIds.length;

  for (const leadId of leadIds) {
    try {
      // Use the orchestrator for each lead
      const { runFullPipeline } = await import('./orchestrator');
      const pipelineResult = await runFullPipeline(leadId, capabilities as any);

      results.push({
        leadId,
        status: pipelineResult.overallStatus,
        fieldsEnriched: pipelineResult.fieldsEnriched,
      });

      if (pipelineResult.overallStatus !== 'failed') {
        completed++;
      } else {
        failed++;
      }
    } catch (err) {
      results.push({ leadId, status: 'failed', fieldsEnriched: [] });
      failed++;
    }

    if (onProgress) {
      onProgress(completed + failed, total, leadId);
    }

    // Rate limit: wait between leads
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  return { completed, failed, results };
}

// ============================================================
// Cosine similarity
// ============================================================

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dotProduct / denominator;
}
