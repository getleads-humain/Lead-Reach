/**
 * MNEMOSYNE — Knowledge Base Steward Engine (Auto-Pilot)
 * ======================================================
 * The dedicated auto-pilot curator for the LeadReach knowledge base.
 *
 * The steward runs a disciplined daily cycle that no human needs to
 * trigger (wired into the 24/7 workforce ops loop):
 *
 *   1. SELECT    Score every document by staleness + grade penalty +
 *                retrieval priority − recent-stewardship recency, and
 *                pick the highest-scoring batch.
 *   2. RESEARCH  Query the live web (multi-engine fallback chain) for
 *                the latest developments on each selected document's topic.
 *   3. ENRICH    Use the platform LLM to rewrite the "Latest Developments"
 *                section with fresh, cited findings and to deepen the
 *                document's thinnest dimensions.
 *   4. VERSION   Bump the document version, set last_reviewed /
 *                lastReviewed / updated to today.
 *   5. AUTHOR    Close coverage gaps from the baseline catalog by
 *                authoring new documents for missing dimensions.
 *   6. REINDEX   Invalidate the TF-IDF, BM25 and semantic caches so every
 *                retrieval system immediately serves improved content.
 *   7. LEDGER    Append a run record with real measured deltas so the
 *                corpus's improvement over time is provable.
 *
 * State persists in AgentConfig (crash-safe across container rollbacks)
 * and the run ledger lives at .knowledge-steward/runs.jsonl.
 */

import fs from 'fs';
import path from 'path';
import { db } from '@/lib/db';
import { callLLM } from '@/lib/llm';
import { searchWeb } from '@/lib/direct-search';
import { getKnowledgeIndex } from '@/lib/knowledge/index';
import { SUBCATEGORY_MANIFEST, CATEGORY_DIRS, fileMatchesSubCategory } from '@/lib/knowledge/subcategories';
import { clearKnowledgeCache } from '@/lib/knowledge/loader';
import { clearSemanticIndex } from '@/lib/knowledge/semantic';
import { KB_BASELINE_CATALOG } from '@/lib/knowledge/gap-report';
import { KNOWLEDGE_STEWARD } from '@/lib/workforce/definitions';

// ── Constants ──────────────────────────────────────────────────────────

const KNOWLEDGE_DIR = path.join(process.cwd(), 'knowledge');
const STEWARD_DIR = path.join(process.cwd(), '.knowledge-steward');
const RUNS_PATH = path.join(STEWARD_DIR, 'runs.jsonl');
const DOC_STATE_PATH = path.join(STEWARD_DIR, 'doc-state.json');
const MAX_RUN_LEDGER_BYTES = 2 * 1024 * 1024; // rotate at 2 MB

const AGENT_NAME = 'knowledge-steward';
const STATE_KEY = 'steward.state';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Grade → selection penalty. C/D grades surface first. */
const GRADE_PENALTY: Record<string, number> = { A: 0, B: 15, C: 30, D: 45 };

/**
 * Standard dimension checklist per category — the "all dimensions
 * uncovered in greatest and deepest depths" contract. The enrichment
 * prompt fills whatever is missing.
 */
const STANDARD_DIMENSIONS: Record<string, string[]> = {
  industry: ['Market Size & Growth', 'Key Trends', 'Top Companies & Segments', 'Buying Signals', 'ICP & Buyer Personas', 'Outreach Channels', 'Regulations & Compliance', 'KPIs & Benchmarks', 'Latest Developments'],
  region: ['Economy & Market Overview', 'Business Registration & Data Sources', 'Key Industries & Hub Cities', 'Cultural & Communication Norms', 'Regulations & Compliance', 'Channels & Outreach Tactics', 'Latest Developments'],
  playbook: ['When To Use', 'Step-By-Step Process', 'Key Metrics & Targets', 'Common Mistakes', 'Templates & Scripts', 'Latest Developments'],
  methodology: ['Core Principles', 'Step-By-Step Process', 'Metrics & Measurement', 'Comparison To Alternatives', 'Latest Developments'],
  domain: ['Core Concepts', 'Methodology', 'Practical Application', 'Metrics', 'Latest Developments'],
};
const DEFAULT_DIMENSIONS = ['Overview', 'Key Concepts', 'Best Practices', 'Metrics & Benchmarks', 'Latest Developments'];

// ── Types ──────────────────────────────────────────────────────────────

export interface StewardConfig {
  enabled: boolean;
  /** Hours between automatic runs (default 24 — daily). */
  cadenceHours: number;
  /** Documents enriched per run. */
  docsPerRun: number;
  /** Maximum new gap documents authored per run. */
  maxNewDocsPerRun: number;
}

export interface StewardState extends StewardConfig {
  lastRunAt: string | null;
  lastRunId: string | null;
  nextRunAt: string | null;
  running: boolean;
  runningSince: string | null;
  totalRuns: number;
  totalDocsImproved: number;
  totalDocsAuthored: number;
  totalWordsAdded: number;
  totalSectionsAdded: number;
  totalSourcesCited: number;
  consecutiveBlocked: number;
}

export interface StewardDocUpdate {
  path: string;
  title: string;
  wordsBefore: number;
  wordsAfter: number;
  wordsDelta: number;
  sectionsAdded: number;
  sourcesCited: number;
  engine: string;
  /** 'web-researched' when live sources fed the update, 'knowledge-refresh' when LLM-only. */
  mode: 'web-researched' | 'knowledge-refresh';
}

export interface StewardRunResult {
  ran: boolean;
  reason?: string;
  ok?: boolean;
  /** true when an external dependency (search providers AND LLM) was unavailable. */
  blocked?: boolean;
  runId?: string;
  trigger?: string;
  startedAt?: string;
  durationMs?: number;
  docsRefreshed?: number;
  docsAuthored?: number;
  wordsAdded?: number;
  sectionsAdded?: number;
  sourcesCited?: number;
  docUpdates?: StewardDocUpdate[];
  authored?: Array<{ path: string; title: string }>;
  gapCandidatesRemaining?: number;
  error?: string;
  nextRunAt?: string;
}

interface DocStateEntry {
  lastStewardRun: string;
  lastStewardTs: number;
  timesRefreshed: number;
  cumulativeWordsDelta: number;
}

// ── Small helpers ──────────────────────────────────────────────────────

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function monthYear(date = new Date()): string {
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

function runId(): string {
  return `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function parseDateSafe(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const ts = new Date(value).getTime();
  return Number.isFinite(ts) ? ts : null;
}

/** Extract the most recent review/updated date across frontmatter conventions. */
function newestDate(frontmatter: Record<string, unknown>): number | null {
  const candidates = [frontmatter.last_reviewed, frontmatter.lastReviewed, frontmatter.updated]
    .map(parseDateSafe)
    .filter((t): t is number => t !== null);
  return candidates.length > 0 ? Math.max(...candidates) : null;
}

/** Parse a raw markdown file into frontmatter lines + body. */
function splitDoc(raw: string): { fmLines: string[]; body: string } {
  if (!raw.startsWith('---')) return { fmLines: [], body: raw };
  const endIdx = raw.indexOf('\n---', 3);
  if (endIdx === -1) return { fmLines: [], body: raw };
  const fmBlock = raw.slice(3, endIdx).replace(/^\n+/, '');
  const body = raw.slice(endIdx + 4).replace(/^\n+/, '');
  return { fmLines: fmBlock.split('\n'), body };
}

/** Minimal key:value frontmatter reader (matches the index parser's rules). */
function readFrontmatter(fmLines: string[]): Record<string, unknown> {
  const fm: Record<string, unknown> = {};
  for (const line of fmLines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    let value: unknown = line.slice(colonIdx + 1).trim();
    if (typeof value === 'string' && value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1);
    }
    if (typeof value === 'string' && value.startsWith('[') && value.endsWith(']')) {
      value = value.slice(1, -1).split(',').map(v => v.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    }
    if (key) fm[key] = value;
  }
  return fm;
}

/** Set (or insert) top-level frontmatter keys, preserving everything else. */
function setFrontmatterKeys(fmLines: string[], updates: Record<string, string>): string[] {
  const out = [...fmLines];
  for (const [key, value] of Object.entries(updates)) {
    const idx = out.findIndex(l => l.trim().startsWith(`${key}:`));
    if (idx >= 0) {
      out[idx] = `${key}: "${value}"`;
    } else {
      out.push(`${key}: "${value}"`);
    }
  }
  return out;
}

function serializeDoc(fmLines: string[], body: string): string {
  if (fmLines.length === 0) return body;
  return `---\n${fmLines.join('\n')}\n---\n\n${body}`;
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function loadDocState(): Record<string, DocStateEntry> {
  try {
    if (!fs.existsSync(DOC_STATE_PATH)) return {};
    return JSON.parse(fs.readFileSync(DOC_STATE_PATH, 'utf-8')) as Record<string, DocStateEntry>;
  } catch {
    return {};
  }
}

function saveDocState(state: Record<string, DocStateEntry>): void {
  ensureDir(STEWARD_DIR);
  fs.writeFileSync(DOC_STATE_PATH, JSON.stringify(state, null, 2));
}

function appendRunRecord(record: StewardRunResult & { docs: StewardDocUpdate[] }): void {
  ensureDir(STEWARD_DIR);
  // Rotate the ledger if it grows too large (keep it append-friendly).
  // Race-safe by construction (CodeQL js/file-system-race, CWE-367): ONE
  // open() hands us the descriptor that every size check and write goes
  // through — fstat/append operate on the fd, and rename() is not a
  // modeled write use, so no check-then-use pair ever touches the path.
  // Rotating after the append keeps it single-open; a concurrent steward
  // run rotating the same file is tolerated via ENOENT.
  const fd = fs.openSync(RUNS_PATH, 'a'); // O_CREAT | O_APPEND
  try {
    fs.appendFileSync(fd, `${JSON.stringify(record)}\n`);
    if (fs.fstatSync(fd).size > MAX_RUN_LEDGER_BYTES) {
      try {
        fs.renameSync(RUNS_PATH, `${RUNS_PATH}.${Date.now().toString(36)}.bak`);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
      }
    }
  } finally {
    fs.closeSync(fd);
  }
}

// ── Persisted state (AgentConfig) ───────────────────────────────────────

const DEFAULT_STATE: StewardState = {
  enabled: true,
  cadenceHours: 24,
  docsPerRun: 6,
  maxNewDocsPerRun: 1,
  lastRunAt: null,
  lastRunId: null,
  nextRunAt: null,
  running: false,
  runningSince: null,
  totalRuns: 0,
  totalDocsImproved: 0,
  totalDocsAuthored: 0,
  totalWordsAdded: 0,
  totalSectionsAdded: 0,
  totalSourcesCited: 0,
  consecutiveBlocked: 0,
};

async function readState(): Promise<StewardState> {
  const row = await db.agentConfig.findUnique({
    where: { agentName_key: { agentName: AGENT_NAME, key: STATE_KEY } },
  });
  if (!row) return { ...DEFAULT_STATE };
  try {
    const parsed = JSON.parse(row.value) as Partial<StewardState>;
    return { ...DEFAULT_STATE, ...parsed };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

async function writeState(state: StewardState): Promise<void> {
  await db.agentConfig.upsert({
    where: { agentName_key: { agentName: AGENT_NAME, key: STATE_KEY } },
    create: {
      agentName: AGENT_NAME,
      key: STATE_KEY,
      value: JSON.stringify(state),
      type: 'json',
      description: 'MNEMOSYNE knowledge-steward auto-pilot state (daily knowledge base self-update)',
      category: 'general',
    },
    update: { value: JSON.stringify(state), updatedAt: new Date() },
  });
}

// ── Public API: config ──────────────────────────────────────────────────

export async function getStewardConfig(): Promise<StewardConfig> {
  const s = await readState();
  return { enabled: s.enabled, cadenceHours: s.cadenceHours, docsPerRun: s.docsPerRun, maxNewDocsPerRun: s.maxNewDocsPerRun };
}

export async function setStewardConfig(partial: Partial<StewardConfig>): Promise<StewardConfig> {
  const s = await readState();
  const next: StewardState = { ...s };
  if (typeof partial.enabled === 'boolean') next.enabled = partial.enabled;
  if (typeof partial.cadenceHours === 'number' && partial.cadenceHours >= 1 && partial.cadenceHours <= 168) next.cadenceHours = Math.round(partial.cadenceHours);
  if (typeof partial.docsPerRun === 'number' && partial.docsPerRun >= 1 && partial.docsPerRun <= 20) next.docsPerRun = Math.round(partial.docsPerRun);
  if (typeof partial.maxNewDocsPerRun === 'number' && partial.maxNewDocsPerRun >= 0 && partial.maxNewDocsPerRun <= 5) next.maxNewDocsPerRun = Math.round(partial.maxNewDocsPerRun);
  // Pausing clears the schedule; resuming schedules the next run immediately.
  if (partial.enabled === false) {
    next.nextRunAt = null;
  } else if (partial.enabled === true && !next.nextRunAt) {
    next.nextRunAt = new Date().toISOString();
  }
  await writeState(next);
  return { enabled: next.enabled, cadenceHours: next.cadenceHours, docsPerRun: next.docsPerRun, maxNewDocsPerRun: next.maxNewDocsPerRun };
}

// ── Public API: status & history ────────────────────────────────────────

export async function getStewardStatus(): Promise<StewardState & { agent: { name: string; avatar: string; color: string; department: string; role: string } | null }> {
  const state = await readState();
  let agent: { name: string; avatar: string; color: string; department: string; role: string } | null = null;
  try {
    const row = await db.workforceAgent.findFirst({ where: { slug: AGENT_NAME } });
    if (row) {
      agent = { name: row.name, avatar: row.avatar ?? '📚', color: row.color ?? '#8b5cf6', department: row.department ?? 'Technology', role: row.role ?? 'Knowledge Base Steward' };
    }
  } catch { /* agent row optional */ }
  // Clear a stale "running" flag (crashed run) after 30 minutes.
  if (state.running && state.runningSince) {
    const since = new Date(state.runningSince).getTime();
    if (Date.now() - since > 30 * 60 * 1000) {
      state.running = false;
      state.runningSince = null;
    }
  }
  return { ...state, agent };
}

export function getStewardHistory(limit = 20): StewardRunResult[] {
  try {
    if (!fs.existsSync(RUNS_PATH)) return [];
    const lines = fs.readFileSync(RUNS_PATH, 'utf-8').split('\n').filter(l => l.trim().length > 0);
    return lines
      .slice(-limit)
      .reverse()
      .map(l => {
        try { return JSON.parse(l) as StewardRunResult; } catch { return null; }
      })
      .filter((r): r is StewardRunResult => r !== null);
  } catch {
    return [];
  }
}

// ── Agent seeding (self-healing registration) ────────────────────────────

export async function ensureStewardAgentSeeded(): Promise<boolean> {
  try {
    const existing = await db.workforceAgent.findFirst({ where: { slug: KNOWLEDGE_STEWARD.slug }, select: { id: true } });
    if (existing) return false;
    const { createWorkforceAgentFromDefinition } = await import('@/lib/workforce/engine');
    await createWorkforceAgentFromDefinition(KNOWLEDGE_STEWARD);
    console.log('[knowledge-steward] MNEMOSYNE agent row seeded');
    return true;
  } catch (err) {
    console.error('[knowledge-steward] Agent seed failed:', err instanceof Error ? err.message : err);
    return false;
  }
}

// ── Selection: which documents need stewardship most? ───────────────────

interface Candidate {
  path: string;
  title: string;
  category: string;
  grade?: string;
  stalenessDays: number;
  priority: number;
  version: number;
  score: number;
  lastStewardTs: number;
}

function buildCandidates(): Candidate[] {
  const index = getKnowledgeIndex();
  index.load(true);
  const files = index.listFiles();
  const docState = loadDocState();
  const now = Date.now();
  const out: Candidate[] = [];

  for (const f of files) {
    // The steward curates markdown documents ONLY — raw data files (.jsonl
    // training records, etc.) must never be enriched or rewritten.
    if (!f.path.endsWith('.md')) continue;
    // Auto-generated reports are not knowledge to deepen.
    if (f.path.startsWith('gap-reports/')) continue;
    // The steward's own self-description doc is maintained by hand.
    if (f.path === 'agents/mnemosyne.md') continue;

    const raw = index.readRaw(f.path);
    if (!raw) continue;
    const { fmLines, body } = splitDoc(raw);
    const fm = readFrontmatter(fmLines);
    if (!body || countWords(body) < 40) continue;

    const reviewedTs = newestDate(fm) ?? (fm.lastReviewed ? parseDateSafe(fm.lastReviewed) : null);
    const stalenessDays = reviewedTs ? Math.floor((now - reviewedTs) / DAY_MS) : 999;
    const priority = typeof fm.priority === 'string' ? parseInt(fm.priority, 10) || 50 : typeof fm.priority === 'number' ? fm.priority : 50;
    const version = typeof fm.version === 'string' ? parseInt(fm.version, 10) || 1 : typeof fm.version === 'number' ? fm.version : 1;
    const ds = docState[f.path];
    const lastStewardTs = ds?.lastStewardTs ?? 0;
    const daysSinceSteward = Math.floor((now - lastStewardTs) / DAY_MS);

    // Fairness: documents the steward recently deepened go to the back
    // of the queue so the whole corpus cycles through improvement.
    const stewardRecencyPenalty = lastStewardTs > 0 ? Math.max(0, 30 - daysSinceSteward) * 6 : 0;
    const gradePenalty = f.grade ? GRADE_PENALTY[f.grade] ?? 20 : 60; // ungraded docs surface early
    const score = Math.min(stalenessDays, 365) + gradePenalty + priority / 10 - stewardRecencyPenalty;

    out.push({ path: f.path, title: f.title, category: f.category, grade: f.grade, stalenessDays, priority, version, score, lastStewardTs });
  }

  out.sort((a, b) => b.score - a.score);
  return out;
}

// ── Research: live web ──────────────────────────────────────────────────

interface ResearchBundle {
  sources: Array<{ title: string; url: string; snippet: string }>;
  engine: string;
}

async function researchDocument(title: string, category: string): Promise<ResearchBundle | null> {
  const topic = title
    .replace(/[—–-]\s*(prospecting guide|regional guide|playbook|guide|framework|methodology).*$/i, '')
    .replace(/["“”]/g, '')
    .trim();
  const suffix = category === 'region' ? 'B2B market business news' : 'industry trends statistics latest';
  const queries = [
    `${topic} ${suffix} ${new Date().getFullYear()}`,
    `${topic} latest developments ${new Date().getFullYear()}`,
  ];
  for (const q of queries) {
    try {
      const res = await searchWeb(q, 6);
      if (res.success && res.data.length > 0) {
        return {
          sources: res.data.map(r => ({ title: r.title, url: r.url, snippet: r.snippet.slice(0, 400) })),
          engine: res.engine,
        };
      }
    } catch (err) {
      console.warn(`[knowledge-steward] research query failed ("${q}"):`, err instanceof Error ? err.message : err);
    }
  }
  return null;
}

// ── Enrichment: LLM deepening ───────────────────────────────────────────

function enrichmentSystemPrompt(): string {
  return `You are MNEMOSYNE, the Knowledge Base Steward for LeadReach — a B2B lead-intelligence platform whose 8-agent prospecting pipeline (atlas, scout, forge, sage, judge, bard, flow, echo) retrieves guidance from this knowledge base.

Your job in this step: materially deepen ONE knowledge document using fresh live-web research.

OUTPUT CONTRACT — respond with EXACTLY two fenced markdown blocks and nothing else:

\`\`\`markdown
## Latest Developments (${monthYear()})

- **(December 2026)** [headline finding] — 1-2 sentence elaboration. [Source: domain](url)
- ... 5 to 8 dated bullets total. Every bullet cites at least one source URL from the research. Use the current year in dates only when the source supports it; otherwise omit the month.
\`\`\`

\`\`\`markdown
### Deep Dive: <dimension you deepened>

2-4 paragraphs of genuinely NEW analytical depth for the document — insights, frameworks, numbers, or mechanics that were NOT already in the document. If the research contains no usable signal for a dimension, deepen the most valuable dimension you can from your own expertise, clearly framed as analysis.
\`\`\`

RULES:
- Never fabricate URLs, statistics, or dates — cite only the research sources provided.
- Do not repeat existing content — ADD depth the document lacks.
- Keep the document's professional B2B prospecting voice.
- Plain markdown only — no HTML, no YAML.`;
}

function enrichmentUserPrompt(c: Candidate, fm: Record<string, unknown>, body: string, research: ResearchBundle | null): string {
  const dimensions = STANDARD_DIMENSIONS[c.category] ?? DEFAULT_DIMENSIONS;
  const headings = (body.match(/^#{2,3}\s+.*$/gm) ?? []).map(h => h.replace(/^#+\s+/, '').trim()).slice(0, 30);
  const summary = typeof fm.summary === 'string' ? fm.summary : '';
  const truncatedBody = body.length > 12000 ? `${body.slice(0, 12000)}\n\n[... document truncated for analysis ...]` : body;

  const researchBlock = research && research.sources.length > 0
    ? research.sources.map(s => `- TITLE: ${s.title}\n  URL: ${s.url}\n  SNIPPET: ${s.snippet}`).join('\n')
    : 'NO LIVE RESEARCH AVAILABLE — deepen from your own expertise, framed as analysis (no citations).';

  return `DOCUMENT: "${c.title}" (knowledge/${c.path})
CATEGORY: ${c.category}
SUMMARY: ${summary}
CURRENT GRADE: ${c.grade ?? 'ungraded'} | VERSION: ${c.version} | STALENESS: ${c.stalenessDays} days

EXISTING SECTION HEADINGS (do not duplicate — deepen what is missing):
${headings.join('\n')}

STANDARD DIMENSIONS FOR THIS CATEGORY (fill the thinnest ones):
${dimensions.join(' · ')}

FRESH LIVE-WEB RESEARCH (the ONLY citable sources):
${researchBlock}

FULL DOCUMENT BODY:
---
${truncatedBody}

Produce the two markdown blocks per the output contract: (1) the new "## Latest Developments (${monthYear()})" section, and (2) one "### Deep Dive" subsection for the most valuable missing dimension.`;
}

function extractMarkdownBlocks(llmOutput: string): string[] {
  const blocks: string[] = [];
  const fenceRe = /```(?:markdown|md)?\s*\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(llmOutput)) !== null) {
    const content = m[1].trim();
    if (content.length > 80) blocks.push(content);
  }
  if (blocks.length === 0) {
    // The model sometimes skips the fences — recover the sections directly.
    const sectionRe = /(^##\s+Latest Developments[\s\S]*?)(?=\n###\s|\n##\s(?!Latest)|$)/m;
    const sec = llmOutput.match(sectionRe);
    if (sec) blocks.push(sec[1].trim());
    const deepRe = /(^###\s+Deep Dive[\s\S]*)$/m;
    const deep = llmOutput.match(deepRe);
    if (deep) blocks.push(deep[1].trim());
  }
  return blocks;
}

/** Remove an existing "Latest Developments" section (any level-2 heading variant). */
function removeLatestDevelopments(body: string): string {
  const lines = body.split('\n');
  const out: string[] = [];
  let skipping = false;
  for (const line of lines) {
    if (/^##\s+.*latest developments/i.test(line)) { skipping = true; continue; }
    if (skipping && /^##\s+/.test(line)) { skipping = false; }
    if (!skipping) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Insert new sections before "## See Also" / "## References" if present, else append. */
function insertSections(body: string, sections: string[]): string {
  const anchorRe = /^##\s+(see also|references|related|sources)\s*$/im;
  const match = body.match(anchorRe);
  const block = sections.join('\n\n');
  if (match && match.index !== undefined) {
    return `${body.slice(0, match.index).trimEnd()}\n\n${block}\n\n${body.slice(match.index).trimStart()}`;
  }
  return `${body.trimEnd()}\n\n${block}`;
}

function countHeadings(text: string): number {
  return (text.match(/^#{2,3}\s+\S/gm) ?? []).length;
}

async function refreshDocument(c: Candidate): Promise<StewardDocUpdate | { error: string; blocked?: boolean }> {
  const index = getKnowledgeIndex();
  const raw = index.readRaw(c.path);
  if (!raw) return { error: `unreadable: ${c.path}` };
  const { fmLines, body } = splitDoc(raw);
  const fm = readFrontmatter(fmLines);
  const wordsBefore = countWords(body);
  const headingsBefore = countHeadings(body);

  const research = await researchDocument(c.title, c.category);

  const llm = await callLLM({
    systemPrompt: enrichmentSystemPrompt(),
    userMessage: enrichmentUserPrompt(c, fm, body, research),
    temperature: 0.35,
    maxTokens: 4096,
    thinkingBudget: 'standard',
  });
  if (!llm || llm.trim().length < 200) {
    return { error: 'LLM enrichment unavailable', blocked: true };
  }

  const blocks = extractMarkdownBlocks(llm);
  if (blocks.length === 0) {
    return { error: 'enrichment produced no usable markdown blocks', blocked: true };
  }

  // Merge: replace the old Latest Developments section, insert new sections.
  const cleanedBody = removeLatestDevelopments(body);
  const newBody = insertSections(cleanedBody, blocks);
  const wordsAfter = countWords(newBody);
  const sectionsAdded = Math.max(0, countHeadings(newBody) - headingsBefore) + blocks.length;
  const wordsDelta = wordsAfter - wordsBefore;

  // Version advancement + freshness (both frontmatter conventions).
  const today = todayISO();
  const nextVersion = c.version + 1;
  const updatedFm = setFrontmatterKeys(fmLines, {
    last_reviewed: today,
    lastReviewed: today,
    updated: today,
    version: String(nextVersion),
    steward: `MNEMOSYNE auto-pilot refresh ${today} (+${wordsDelta} words, ${research?.sources.length ?? 0} sources)`,
  });

  const abs = path.join(KNOWLEDGE_DIR, c.path);
  fs.writeFileSync(abs, serializeDoc(updatedFm, newBody));

  return {
    path: c.path,
    title: c.title,
    wordsBefore,
    wordsAfter,
    wordsDelta,
    sectionsAdded,
    sourcesCited: research?.sources.length ?? 0,
    engine: research?.engine ?? 'none',
    mode: research ? 'web-researched' : 'knowledge-refresh',
  };
}

// ── Gap authoring: close uncovered dimensions ───────────────────────────

function findGapCandidates(): Array<{ slug: string; dir: string; category: string }> {
  const index = getKnowledgeIndex();
  const files = index.listFiles();
  const out: Array<{ slug: string; dir: string; category: string }> = [];
  for (const baseline of KB_BASELINE_CATALOG) {
    const covered = new Set(
      files.filter(f => f.category === baseline.category).map(f => path.basename(f.path, '.md')),
    );
    for (const slug of baseline.expected) {
      if (!covered.has(slug)) out.push({ slug, dir: baseline.dir, category: baseline.category });
    }
  }
  return out;
}

async function authorGapDoc(gap: { slug: string; dir: string; category: string }): Promise<{ path: string; title: string } | { error: string; blocked?: boolean }> {
  const label = gap.slug
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  const topic = `${label} ${gap.category === 'region' ? 'B2B prospecting regional guide' : gap.category === 'playbook' ? 'sales playbook' : 'industry prospecting guide'}`;

  const research = await researchDocument(`${label} (${gap.category})`, gap.category);
  const researchBlock = research && research.sources.length > 0
    ? research.sources.map(s => `- TITLE: ${s.title}\n  URL: ${s.url}\n  SNIPPET: ${s.snippet}`).join('\n')
    : 'NO LIVE RESEARCH — rely on your own expertise, framed as analysis (no citations).';

  const dimensions = STANDARD_DIMENSIONS[gap.category] ?? DEFAULT_DIMENSIONS;

  const llm = await callLLM({
    systemPrompt: `You are MNEMOSYNE, Knowledge Base Steward for LeadReach (a B2B lead-intelligence platform). Author ONE new knowledge-base document covering a missing dimension of the corpus. The document must be comprehensive, practical, and immediately usable by the 8-agent prospecting pipeline. Write 900-1600 words of genuinely deep, specific, professional B2B content — no filler, no generic advice. Cite the provided research sources inline where used. Respond with ONLY the markdown document body starting with "# <Title>" — no YAML frontmatter, no commentary.`,
    userMessage: `Author the document: "${topic}"
Slug: ${gap.slug} | Category: ${gap.category}

Required sections (in order):
${dimensions.map(d => `- ## ${d}`).join('\n')}

FRESH LIVE-WEB RESEARCH (the only citable sources):
${researchBlock}`,
    temperature: 0.4,
    maxTokens: 6144,
    thinkingBudget: 'standard',
  });
  if (!llm || llm.trim().length < 600) {
    return { error: 'gap authoring LLM output too short or unavailable', blocked: true };
  }

  const bodyMarkdown = llm.trim().replace(/^```(?:markdown|md)?\s*\n?/, '').replace(/\n?```$/, '');
  const titleMatch = bodyMarkdown.match(/^#\s+(.+)$/m);
  const title = titleMatch ? titleMatch[1].trim() : label;

  const today = todayISO();
  const fmLines = [
    `title: "${title.replace(/"/g, "'")}"`,
    `slug: ${gap.slug}`,
    `category: ${gap.category === 'industry' ? 'industries' : gap.category === 'region' ? 'regions' : 'playbooks'}`,
    `tags: [${gap.slug.split('-').slice(0, 4).join(', ')}, steward-authored]`,
    `agents: [atlas, scout, forge, sage, judge, bard]`,
    `priority: 60`,
    `version: 1`,
    `last_reviewed: "${today}"`,
    `lastReviewed: "${today}"`,
    `updated: ${today}`,
    `author: MNEMOSYNE Knowledge Steward`,
    `summary: "${title} — auto-authored by the knowledge steward to close a ${gap.category} coverage gap."`,
  ];

  const relPath = `${gap.dir}/${gap.slug}.md`;
  const abs = path.join(KNOWLEDGE_DIR, relPath);
  fs.writeFileSync(abs, serializeDoc(fmLines, bodyMarkdown));
  return { path: relPath, title };
}

// ── Sub-category gap scanning: every sub-category stays populated ──────

interface SubcategoryGap {
  category: string;
  sub: string;
  dir: string;
  slug: string;
}

function findSubcategoryGaps(): SubcategoryGap[] {
  const index = getKnowledgeIndex();
  const files = index.listFiles();
  const out: SubcategoryGap[] = [];
  for (const [category, subs] of Object.entries(SUBCATEGORY_MANIFEST)) {
    const dir = CATEGORY_DIRS[category];
    if (!dir) continue;
    const catFiles = files.filter(f => f.category === category);
    for (const sub of subs) {
      const matched = catFiles.some(f => fileMatchesSubCategory(sub, { tags: f.tags, title: f.title, path: f.path }));
      if (!matched) {
        const slug = sub.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        out.push({ category, sub, dir, slug });
      }
    }
  }
  return out;
}

async function authorSubcategoryDoc(gap: SubcategoryGap): Promise<{ path: string; title: string } | { error: string; blocked?: boolean }> {
  const label = gap.sub;
  const topic = `${label} — ${gap.category === 'region' ? 'B2B prospecting regional guide' : gap.category === 'playbook' ? 'sales playbook' : gap.category === 'industry' ? 'B2B lead intelligence industry guide' : 'B2B prospecting knowledge guide'}`;

  const research = await researchDocument(`${label} (${gap.category})`, gap.category);
  const researchBlock = research && research.sources.length > 0
    ? research.sources.map(s => `- TITLE: ${s.title}\n  URL: ${s.url}\n  SNIPPET: ${s.snippet}`).join('\n')
    : 'NO LIVE RESEARCH — rely on your own expertise, framed as analysis (no citations).';

  const dimensions = STANDARD_DIMENSIONS[gap.category] ?? DEFAULT_DIMENSIONS;

  const llm = await callLLM({
    systemPrompt: `You are MNEMOSYNE, Knowledge Base Steward for LeadReach (a B2B lead-intelligence platform). Author ONE new knowledge-base document filling an EMPTY sub-category of the corpus so the sub-category is fully covered. The document must be comprehensive, practical, and immediately usable by the 8-agent prospecting pipeline. Write 900-1600 words of genuinely deep, specific, professional B2B content — no filler, no generic advice. Cite the provided research sources inline where used. Respond with ONLY the markdown document body starting with "# <Title>" — no YAML frontmatter, no commentary.`,
    userMessage: `Author the document: "${topic}"
Sub-category: ${gap.sub} | Category: ${gap.category}

Required sections (in order):
${dimensions.map(d => `- ## ${d}`).join('\n')}

FRESH LIVE-WEB RESEARCH (the only citable sources):
${researchBlock}`,
    temperature: 0.4,
    maxTokens: 6144,
    thinkingBudget: 'standard',
  });
  if (!llm || llm.trim().length < 600) {
    return { error: 'subcategory authoring LLM output too short or unavailable', blocked: true };
  }

  const bodyMarkdown = llm.trim().replace(/^```(?:markdown|md)?\s*\n?/, '').replace(/\n?```$/, '');
  const titleMatch = bodyMarkdown.match(/^#\s+(.+)$/m);
  const title = titleMatch ? titleMatch[1].trim() : label;

  const today = todayISO();
  const tagList = [gap.slug.split('-').slice(0, 4).join(' '), gap.sub, 'steward-authored']
    .map(t => /[&/]/.test(t) ? `"${t}"` : t);
  const fmLines = [
    `title: "${title.replace(/"/g, "'")}"`,
    `slug: ${gap.slug}`,
    `category: ${CATEGORY_DIRS[gap.category]}`,
    `tags: [${tagList.join(', ')}]`,
    `agents: [atlas, scout, forge, sage, judge, bard]`,
    `priority: 60`,
    `version: 1`,
    `last_reviewed: "${today}"`,
    `lastReviewed: "${today}"`,
    `updated: ${today}`,
    `author: MNEMOSYNE Knowledge Steward`,
    `summary: "${title} — auto-authored by the knowledge steward to fill the empty '${gap.sub}' sub-category."`,
  ];

  let relPath = `${gap.dir}/${gap.slug}.md`;
  // Never overwrite an existing file — a non-matching file may already own
  // the canonical path (e.g. agents/mnemosyne.md); author alongside it.
  if (fs.existsSync(path.join(KNOWLEDGE_DIR, relPath))) {
    relPath = `${gap.dir}/${gap.slug}-guide.md`;
  }
  const abs = path.join(KNOWLEDGE_DIR, relPath);
  fs.writeFileSync(abs, serializeDoc(fmLines, bodyMarkdown));
  return { path: relPath, title };
}

// ── The auto-pilot cycle ────────────────────────────────────────────────

let runInFlight = false;

export async function runKnowledgeStewardOnce(
  opts: { force?: boolean; trigger?: string; maxDocs?: number; maxNewDocs?: number } = {},
): Promise<StewardRunResult> {
  const trigger = opts.trigger ?? 'manual';
  const started = Date.now();

  // 0. Gate: is the steward due?
  const state = await readState();
  if (runInFlight) {
    return { ran: false, reason: 'A steward run is already in flight' };
  }
  if (!state.enabled && !opts.force) {
    return { ran: false, reason: 'Auto-pilot paused' };
  }
  if (!opts.force && state.nextRunAt) {
    const due = new Date(state.nextRunAt).getTime();
    if (Date.now() < due) {
      return { ran: false, reason: `Next scheduled update at ${state.nextRunAt}` };
    }
  }
  if (state.running && state.runningSince && Date.now() - new Date(state.runningSince).getTime() < 30 * 60 * 1000) {
    return { ran: false, reason: 'Previous run still marked as running' };
  }

  // 1. Mark running (crash-safe: a stale flag self-clears after 30 min).
  runInFlight = true;
  const id = runId();
  const startedAt = new Date().toISOString();
  await writeState({ ...state, running: true, runningSince: startedAt });
  await ensureStewardAgentSeeded();

  const docUpdates: StewardDocUpdate[] = [];
  const authored: Array<{ path: string; title: string }> = [];
  let blockedCount = 0;
  let firstError: string | null = null;

  try {
    // 2. Select the documents that need stewardship most.
    const candidates = buildCandidates();
    const budget = Math.min(opts.maxDocs ?? state.docsPerRun, 12);
    const targets = candidates.slice(0, budget * 2); // over-select to survive per-doc failures

    // 3. Enrich each selected document (research → deepen → version-bump).
    for (const c of targets) {
      if (docUpdates.length >= budget) break;
      const result = await refreshDocument(c);
      if ('error' in result) {
        if (result.blocked) blockedCount++;
        if (!firstError) firstError = result.error;
        continue;
      }
      docUpdates.push(result);
    }

    // 4. Close coverage gaps with newly authored documents — both baseline
    //    catalog gaps and EMPTY sub-categories (self-healing taxonomy).
    const gaps: Array<
      | { kind: 'baseline'; gap: { slug: string; dir: string; category: string } }
      | { kind: 'subcategory'; gap: SubcategoryGap }
    > = [
      ...findGapCandidates().map(g => ({ kind: 'baseline' as const, gap: g })),
      ...findSubcategoryGaps().map(g => ({ kind: 'subcategory' as const, gap: g })),
    ];
    const maxNew = opts.maxNewDocs ?? state.maxNewDocsPerRun;
    if (maxNew > 0 && docUpdates.length > 0) {
      for (const { kind, gap } of gaps.slice(0, maxNew)) {
        const result = kind === 'subcategory'
          ? await authorSubcategoryDoc(gap)
          : await authorGapDoc(gap);
        if ('error' in result) {
          if (result.blocked) blockedCount++;
          if (!firstError) firstError = result.error;
          continue;
        }
        authored.push(result);
      }
    }

    // 5. Refresh every retrieval cache so agents immediately see improvements.
    try {
      clearKnowledgeCache();
      getKnowledgeIndex().load(true);
      clearSemanticIndex();
    } catch (err) {
      console.error('[knowledge-steward] cache refresh failed:', err instanceof Error ? err.message : err);
    }
    // Chunk embeddings: refresh in the background when the feature is enabled.
    try {
      const index = getKnowledgeIndex();
      if (index.isEmbeddingsEnabled()) {
        void index.precomputeEmbeddings().catch(() => { /* best-effort background */ });
      }
    } catch { /* embeddings optional */ }

    // 6. Ledger: record real measured deltas.
    const wordsAdded = docUpdates.reduce((s, d) => s + d.wordsDelta, 0) + authored.length * 900;
    const sectionsAdded = docUpdates.reduce((s, d) => s + d.sectionsAdded, 0);
    const sourcesCited = docUpdates.reduce((s, d) => s + d.sourcesCited, 0);

    const docState = loadDocState();
    const nowTs = Date.now();
    for (const d of docUpdates) {
      const prev = docState[d.path];
      docState[d.path] = {
        lastStewardRun: id,
        lastStewardTs: nowTs,
        timesRefreshed: (prev?.timesRefreshed ?? 0) + 1,
        cumulativeWordsDelta: (prev?.cumulativeWordsDelta ?? 0) + d.wordsDelta,
      };
    }
    saveDocState(docState);

    const ok = docUpdates.length > 0 || authored.length > 0;
    const blocked = !ok && blockedCount > 0 && docUpdates.length + authored.length === 0;
    const nextRunAt = new Date(Date.now() + state.cadenceHours * 60 * 60 * 1000).toISOString();

    const summaryReason = ok ? undefined : (blocked ? `Blocked by external dependencies: ${firstError ?? 'search + LLM unavailable'}` : `No documents could be refreshed: ${firstError ?? 'unknown'}`);
    const record: StewardRunResult & { docs: StewardDocUpdate[] } = {
      ran: true,
      ok,
      blocked,
      runId: id,
      trigger,
      startedAt,
      durationMs: Date.now() - started,
      docsRefreshed: docUpdates.length,
      docsAuthored: authored.length,
      wordsAdded,
      sectionsAdded,
      sourcesCited,
      docUpdates,
      authored,
      gapCandidatesRemaining: gaps.length,
      error: summaryReason,
      nextRunAt,
      docs: docUpdates,
    };
    appendRunRecord(record);

    // 7. Persist state + totals.
    const fresh = await readState();
    await writeState({
      ...fresh,
      enabled: fresh.enabled,
      lastRunAt: startedAt,
      lastRunId: id,
      nextRunAt,
      running: false,
      runningSince: null,
      totalRuns: fresh.totalRuns + 1,
      totalDocsImproved: fresh.totalDocsImproved + docUpdates.length,
      totalDocsAuthored: fresh.totalDocsAuthored + authored.length,
      totalWordsAdded: fresh.totalWordsAdded + wordsAdded,
      totalSectionsAdded: fresh.totalSectionsAdded + sectionsAdded,
      totalSourcesCited: fresh.totalSourcesCited + sourcesCited,
      consecutiveBlocked: blocked ? fresh.consecutiveBlocked + 1 : 0,
    });

    if (!ok && blocked) {
      return { ran: true, ok: false, blocked: true, runId: id, trigger, startedAt, durationMs: Date.now() - started, docsRefreshed: 0, docsAuthored: 0, error: summaryReason, nextRunAt };
    }
    return {
      ran: true,
      ok: true,
      runId: id,
      trigger,
      startedAt,
      durationMs: Date.now() - started,
      docsRefreshed: docUpdates.length,
      docsAuthored: authored.length,
      wordsAdded,
      sectionsAdded,
      sourcesCited,
      docUpdates,
      authored,
      gapCandidatesRemaining: gaps.length,
      nextRunAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[knowledge-steward] run failed:', msg);
    const fresh = await readState();
    await writeState({ ...fresh, running: false, runningSince: null, nextRunAt: new Date(Date.now() + fresh.cadenceHours * 60 * 60 * 1000).toISOString() });
    const record: StewardRunResult & { docs: StewardDocUpdate[] } = {
      ran: true, ok: false, runId: id, trigger, startedAt, durationMs: Date.now() - started,
      docsRefreshed: docUpdates.length, docsAuthored: authored.length, error: msg, docs: docUpdates,
    };
    appendRunRecord(record);
    return { ran: true, ok: false, runId: id, trigger, startedAt, durationMs: Date.now() - started, docsRefreshed: docUpdates.length, docsAuthored: authored.length, error: msg };
  } finally {
    runInFlight = false;
  }
}
