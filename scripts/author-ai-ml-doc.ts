#!/usr/bin/env npx tsx
/**
 * author-ai-ml-doc.ts — write knowledge/industries/ai-ml.md
 * A full-length, web-researched, industry-graded B2B lead-intelligence guide
 * for the AI/ML industry, mirroring the structure of the corpus's other
 * industry guides. Live research feeds a dated, source-cited
 * "Latest Developments" section; the body covers market structure, segments,
 * buyer personas, buying signals, competitive landscape, objections, and
 * LeadReach agent configuration.
 */

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { callLLM } from '../src/lib/llm';
import { searchWeb } from '../src/lib/direct-search';

const OUT = path.join(process.cwd(), 'knowledge', 'industries', 'ai-ml.md');

async function main() {
  if (fs.existsSync(OUT)) {
    console.log('[ai-ml] already exists — delete to regenerate');
    return;
  }

  console.log('[ai-ml] researching live web...');
  let sources: Array<{ title: string; url: string; snippet: string }> = [];
  let engine = 'none';
  for (const q of [
    'AI ML industry market size statistics latest 2026',
    'machine learning software companies B2B sales trends 2026',
    'AI startup funding enterprise adoption statistics 2026',
  ]) {
    try {
      const res = await searchWeb(q, 6);
      if (res.success && res.data.length > 0) {
        sources = res.data.map((r) => ({ title: r.title, url: r.url, snippet: r.snippet.slice(0, 400) }));
        engine = res.engine;
        console.log(`[ai-ml] research: ${res.data.length} results via ${res.engine}`);
        break;
      }
    } catch (err) {
      console.warn('[ai-ml] query failed:', err instanceof Error ? err.message : err);
    }
  }

  const researchBlock = sources.length > 0
    ? sources.map((s) => `- TITLE: ${s.title}\n  URL: ${s.url}\n  SNIPPET: ${s.snippet}`).join('\n')
    : 'NO LIVE RESEARCH — write from general expertise and clearly avoid specific unverifiable numbers.';

  const system = `You are LeadReach Knowledge Engineering writing an industry-graded B2B lead-intelligence guide for the AI/ML industry — the same standard as the corpus's other industry guides (4,000-6,000 words). Audience: LeadReach's 8-agent prospecting pipeline (atlas, scout, forge, sage, judge, bard, flow, echo) and the sales teams configuring it. Cite research sources with [Source: domain](url) ONLY for claims backed by the research; never fabricate URLs or numbers. Plain markdown only.`;

  const user = `Write the guide with EXACTLY these sections:
# AI/ML Industry — B2B Lead Intelligence Guide
## Market Overview & Size — what the AI/ML industry is (ML platforms, AutoML, MLOps, AI applications, foundation-model APIs, AI-native SaaS), market size/growth with real cited figures where research supports them
## Market Structure & Key Segments — segment taxonomy: Foundation Models & APIs, ML Platforms/MLOps, Vertical AI Applications, AI Infrastructure Software, AI-enabled SaaS; representative vendor categories in each
## Buyer Personas — the buying committee for AI/ML purchases (Head of AI/ML, VP Engineering, CTO, Data Science leads, ML Platform leads, RevOps for AI tooling): priorities, KPIs, what each persona cares about
## Buying Signals & Trigger Events — funding rounds, GPU/compute spend, model-in-production announcements, hiring signals (ML engineers, AI researchers), MLOps tool adoption, regulatory filings
## Competitive Landscape — how vendors position; differentiation axes (model performance, TCO, privacy/on-prem, verticalization, integration depth)
## Pricing & Procurement Models — token/API pricing, seat+usage hybrids, enterprise license + committed spend, pilot-to-production paths; procurement/security review norms for AI purchases
## Common Objections & Responses — 6-8 real objections (privacy, hallucination risk, integration cost, build-vs-buy, compliance, ROI measurement) with strong responses
## LeadReach Agent Configuration — concrete guidance: ICP firmographic + technographic filters for AI/ML targets (e.g. requires ml-platform tags, GPU-cloud spend signals), which agents to weight, sequence templates that work for technical buyers, qualification thresholds
## KPIs & Benchmarks — pipeline KPIs specific to AI/ML sales cycles
## Latest Developments — 5-8 dated bullets from the research below, every bullet citing a source URL
## See Also — links to related corpus docs: industries/ai-infrastructure.md, technologies/ files, domain/icp-design-scoring-methodology.md

RESEARCH:
${researchBlock}

Output ONLY the markdown body.`;

  console.log('[ai-ml] composing document...');
  const out = await callLLM({ systemPrompt: system, userMessage: user, temperature: 0.4, maxTokens: 16384, thinkingBudget: 'deep' });
  if (!out || out.trim().length < 4000) {
    console.error(`[ai-ml] LLM output too short: ${out ? out.length : 0} chars — aborting without writing`);
    process.exit(1);
  }
  const body = out.replace(/^```markdown\n?/, '').replace(/\n?```\s*$/, '').trim();
  const today = new Date().toISOString().slice(0, 10);
  const fm = [
    '---',
    'title: "AI/ML Industry — B2B Lead Intelligence Guide"',
    'category: industry',
    'slug: ai-ml',
    'tags: [ai-ml, artificial-intelligence, machine-learning, mlops, llm, foundation-models, generative-ai, "AI/ML"]',
    'agents: [atlas, scout, forge, sage, judge, bard]',
    'industries: [ai-ml, ai-saas, ml-platforms, generative-ai]',
    'intent_types: [research_company, build_icp, compose_outreach]',
    'priority: 90',
    'version: "1"',
    'author: LeadReach Knowledge Engineering',
    'summary: "Complete prospecting intelligence for the AI/ML industry. Foundation models, MLOps platforms, vertical AI applications, AI-native SaaS — market structure, personas, buying signals, objections, and LeadReach agent configuration."',
    `last_reviewed: "${today}"`,
    `lastReviewed: "${today}"`,
    `updated: "${today}"`,
    '---',
    '',
  ].join('\n');
  fs.writeFileSync(OUT, fm + body + '\n');
  const words = body.split(/\s+/).filter(Boolean).length;
  console.log(`[ai-ml] wrote ai-ml.md (${words} words, research engine: ${engine}, ${sources.length} sources)`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
