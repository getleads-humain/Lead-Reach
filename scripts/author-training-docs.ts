#!/usr/bin/env npx tsx
/**
 * author-training-docs.ts
 * =======================
 * Author the 8 agent training-corpus documents (knowledge/training-data/<agent>.md)
 * — one per pipeline agent — grounded in the agent's REAL .jsonl training records.
 *
 * Each generated document documents: the corpus's purpose, record schema (real
 * field names), task taxonomy (real task strings), scoring rationale patterns,
 * coverage matrix, how the agent uses it, and maintenance — all sourced from
 * the actual data, never fabricated.
 *
 * Idempotent: skips agents whose .md already exists (delete the file to regenerate).
 */

import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { callLLM } from '../src/lib/llm';

const KB_DIR = path.join(process.cwd(), 'knowledge', 'training-data');

const AGENTS: Array<{ slug: string; name: string; role: string; jsonl: string; docTitle: string; docFocus: string }> = [
  { slug: 'atlas', name: 'Atlas', role: 'Orchestrator', jsonl: 'atlas-decomposition.jsonl', docTitle: 'Atlas Training Corpus — Campaign Decomposition Examples', docFocus: 'decomposing campaign briefs into structured multi-agent execution plans' },
  { slug: 'scout', name: 'Scout', role: 'Discovery', jsonl: 'scout-prospect-discovery.jsonl', docTitle: 'Scout Training Corpus — Prospect Discovery Examples', docFocus: 'discovering and filtering prospects against ICP constraints' },
  { slug: 'forge', name: 'Forge', role: 'Enrichment', jsonl: 'forge-enrichment.jsonl', docTitle: 'Forge Training Corpus — Lead Enrichment Examples', docFocus: 'enriching leads with technographics, verification, and cross-referenced attributes' },
  { slug: 'sage', name: 'Sage', role: 'Research', jsonl: 'sage-research.jsonl', docTitle: 'Sage Training Corpus — Research & Intelligence Examples', docFocus: 'answering research questions with sourced, dated, scored findings' },
  { slug: 'judge', name: 'Judge', role: 'Qualification', jsonl: 'judge-qualification.jsonl', docTitle: 'Judge Training Corpus — Lead Qualification Examples', docFocus: 'scoring and qualifying enriched leads against ICP fit and intent' },
  { slug: 'bard', name: 'Bard', role: 'Outreach', jsonl: 'bard-outreach.jsonl', docTitle: 'Bard Training Corpus — Outreach Composition Examples', docFocus: 'composing compliant, personalized multi-channel outreach sequences' },
  { slug: 'flow', name: 'Flow', role: 'Pipeline', jsonl: 'flow-pipeline.jsonl', docTitle: 'Flow Training Corpus — Pipeline Execution Examples', docFocus: 'tracking sequence execution, pipeline state, and SLA deadlines' },
  { slug: 'echo', name: 'Echo', role: 'Reports', jsonl: 'echo-report.jsonl', docTitle: 'Echo Training Corpus — Reporting & Analytics Examples', docFocus: 'summarizing campaign performance into metrics and recommendations' },
];

function corpusProfile(jsonlPath: string) {
  const lines = fs.readFileSync(jsonlPath, 'utf-8').split('\n').filter((l) => l.trim());
  const records = lines.map((l) => JSON.parse(l));
  const tasks = Array.from(new Set(records.map((r) => String((r as Record<string, unknown>).task ?? '')))).slice(0, 14);
  const keySets = new Set<string>();
  for (const r of records) {
    for (const k of Object.keys(r as Record<string, unknown>)) keySets.add(k);
  }
  const samples = records.slice(0, 2).map((r) => JSON.stringify(r, null, 1));
  return { count: records.length, tasks, keys: Array.from(keySets), samples };
}

async function authorDoc(agent: typeof AGENTS[number]): Promise<boolean> {
  const outPath = path.join(KB_DIR, `${agent.slug}.md`);
  if (fs.existsSync(outPath)) {
    console.log(`[training-doc] exists, skipping: ${agent.slug}.md`);
    return false;
  }
  const jsonlPath = path.join(KB_DIR, agent.jsonl);
  const p = corpusProfile(jsonlPath);

  const system = `You are LeadReach Knowledge Engineering, documenting the training corpus for the ${agent.name} agent (${agent.role}) of an 8-agent B2B prospecting pipeline. Write a full-length, industry-graded reference document (1,600-2,200 words). Use ONLY facts from the provided corpus profile — never invent record counts, task names, field names, or numbers. Plain markdown, professional tone. No HTML, no YAML.`;

  const user = `AGENT: ${agent.name} — ${agent.role}. Corpus focus: ${agent.docFocus}.

REAL CORPUS PROFILE (from ${agent.jsonl}):
- Total records: ${p.count}
- Distinct task strings (${p.tasks.length} of them shown): ${p.tasks.map((t) => `"${t}"`).join('; ')}
- Union of top-level record keys: ${p.keys.join(', ')}
- Two full sample records:
${p.samples.join('\n---\n')}

Write the document with EXACTLY these sections:
# ${agent.docTitle}
## Overview — what ${agent.name} does in the pipeline, what this corpus trains, why few-shot examples matter for its reliability
## Corpus Composition & Record Schema — the real record count, the real top-level fields and what each carries (derive meaning from the samples)
## Task Taxonomy — the real task strings above, grouped and explained as a taxonomy
## Scoring Rationale & Quality Standards — how rationale fields, confidence values, and sourcing work in the records; what "good output" looks like
## Coverage Matrix — a markdown table mapping task categories to difficulty tiers and what each tier stresses
## How ${agent.name} Uses This Corpus — few-shot retrieval at runtime, consistency of output structure, failure modes it prevents
## Evaluation & Maintenance — how outputs are graded, how the corpus is versioned, how MNEMOSYNE (the knowledge steward) keeps the surrounding knowledge base fresh
## See Also — links to sibling training corpora (relative paths like training-data/scout.md) and the agents' overview docs

Output ONLY the markdown body (no code fences around the whole thing).`;

  const out = await callLLM({ systemPrompt: system, userMessage: user, temperature: 0.4, maxTokens: 8192, thinkingBudget: 'standard' });
  if (!out || out.trim().length < 1200) {
    console.error(`[training-doc] LLM output too short for ${agent.slug}: ${out ? out.length : 0} chars`);
    return false;
  }
  const body = out.replace(/^```markdown\n?/, '').replace(/\n?```\s*$/, '').trim();
  const today = new Date().toISOString().slice(0, 10);
  const fm = [
    '---',
    `title: "${agent.docTitle}"`,
    `slug: training-data-${agent.slug}`,
    'category: training-data',
    `tags: [${agent.slug}, training-data, few-shot, ${agent.role.toLowerCase().replace(/[^a-z]+/g, '-')}]`,
    `agents: [${agent.slug}]`,
    'priority: 70',
    'version: "1"',
    'author: LeadReach Knowledge Engineering',
    `summary: "Reference documentation for the ${agent.name} (${agent.role}) training corpus — ${p.count} few-shot examples covering ${agent.docFocus}."`,
    `last_reviewed: "${today}"`,
    `lastReviewed: "${today}"`,
    `updated: "${today}"`,
    '---',
    '',
  ].join('\n');
  fs.writeFileSync(outPath, fm + body + '\n');
  const words = body.split(/\s+/).filter(Boolean).length;
  console.log(`[training-doc] wrote ${agent.slug}.md (${words} words)`);
  return true;
}

async function main() {
  let written = 0;
  for (const agent of AGENTS) {
    try {
      if (await authorDoc(agent)) written++;
    } catch (err) {
      console.error(`[training-doc] failed for ${agent.slug}:`, err instanceof Error ? err.message : err);
    }
  }
  console.log(`[training-doc] DONE — ${written} new document(s).`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
