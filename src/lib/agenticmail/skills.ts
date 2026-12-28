/**
 * AgenticMail — call-skill loader
 * =================================
 * Serves the vendored AgenticMail built-in call-skill library
 * (vendor/agenticmail/packages/core/src/skills/built-in/ — 200+ JSON
 * phone-call playbooks: discovery calls, gatekeeper handling, objection
 * de-escalation, negotiation anchors, …) to the platform:
 *
 *   - listCallSkills() → browsable summaries for the Comms console + agents
 *   - getCallSkill(id) → full playbook (principles, preconditions, when-to-use)
 *   - startAgentCall(slug, to, task, skillId) folds the playbook into the
 *     voice mission's task brief (see actions.ts)
 *
 * Reading is cached by directory mtime and degrades to an empty list when
 * the vendor snapshot is absent — the platform never crashes because a
 * skill file is missing.
 *
 * Threat model (CodeQL js/file-access-to-http hardening, alert #544):
 * playbook text read from disk is folded by applyCallSkillToTask into a
 * voice mission's task brief, which leaves the process in the POST
 * /calls/start body. The files are vendored, code-controlled assets in
 * this repo (read-only at runtime); skill ids are traversal-guarded and
 * every field passes the NON_PRINTABLE validation barrier below (control,
 * zero-width and Bidi-override characters stripped at parse time) plus a
 * hard length cap. The egress destination is our own self-hosted
 * AgenticMail server (AGENTICMAIL_API_URL) — see client.ts.
 */

import { existsSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/** Vendored built-in skills (override with AGENTICMAIL_SKILLS_DIR). */
export function callSkillsDir(): string {
  const override = (process.env.AGENTICMAIL_SKILLS_DIR || '').trim();
  if (override) return override;
  return resolve(process.cwd(), 'vendor/agenticmail/packages/core/src/skills/built-in');
}

export interface CallSkillSummary {
  id: string;
  name: string;
  category: string;
  tags: string[];
  description: string;
  durationMinutes: number | null;
  recommended: boolean;
  disclaimer: string | null;
}

export interface CallSkillDetail extends CallSkillSummary {
  whenToUse: string | null;
  preconditions: string[];
  principles: string[];
}

/**
 * Curated B2B-outreach subset of the vendored library — the playbooks a
 * lead-generation workforce reaches for most. Everything else remains
 * available by id.
 */
export const RECOMMENDED_SKILL_IDS: readonly string[] = [
  'bant-discovery-call',
  'get-past-gatekeeper',
  'get-past-tier-1-script',
  'reengage-ghosted-lead',
  'voicemail-that-gets-called-back',
  'handle-callback-stall',
  'handle-send-me-an-email-deflection',
  'close-on-concrete-next-step',
  'confirm-agreement-readback',
  'calibrated-questions',
  'rapport-opening-30-seconds',
  'de-escalate-angry-rep',
  'request-supervisor-gracefully',
  'mirror-technique',
  'tactical-empathy-labeling',
  'anchor-and-counter-anchor',
  'when-to-stop-being-polite',
  'ask-for-in-person-meeting',
];

const RECOMMENDED_SET = new Set(RECOMMENDED_SKILL_IDS);

interface SkillFileShape {
  id?: unknown;
  name?: unknown;
  category?: unknown;
  tags?: unknown;
  description?: unknown;
  disclaimer?: unknown;
  context?: {
    when_to_use?: unknown;
    preconditions?: unknown;
    estimated_call_duration_minutes?: unknown;
  };
  principles?: unknown;
}

/**
 * Validation barrier between on-disk skill files and every downstream
 * use (console rendering, agent tools, and the outbound task brief).
 * Playbook text must be printable, bounded prose: control characters
 * (incl. NUL/CR/ESC), zero-width chars, and Bidi overrides (Trojan-Source
 * shaping) are stripped before any value leaves the parser.
 */
const NON_PRINTABLE = /[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u2028\u2029\u202A-\u202E\uFEFF]/g;

function stringList(value: unknown, cap: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.replace(NON_PRINTABLE, ' ').slice(0, 600))
    .slice(0, cap);
}

function text(value: unknown, cap: number): string {
  return typeof value === 'string' ? value.replace(NON_PRINTABLE, ' ').slice(0, cap) : '';
}

let cache: { dir: string; mtimeMs: number; skills: CallSkillSummary[] } | null = null;

function toSummary(raw: SkillFileShape): CallSkillSummary | null {
  const id = text(raw.id, 120);
  const name = text(raw.name, 200);
  if (!id || !name) return null;
  const duration = raw.context?.estimated_call_duration_minutes;
  return {
    id,
    name,
    category: text(raw.category, 60) || 'other',
    tags: stringList(raw.tags, 10),
    description: text(raw.description, 600),
    durationMinutes: typeof duration === 'number' && Number.isFinite(duration) ? duration : null,
    recommended: RECOMMENDED_SET.has(id),
    disclaimer: typeof raw.disclaimer === 'string' ? raw.disclaimer.slice(0, 400) : null,
  };
}

/** All call-skill summaries (sorted by id; empty when the vendor dir is absent). */
export async function listCallSkills(): Promise<CallSkillSummary[]> {
  const dir = callSkillsDir();
  if (!existsSync(dir)) return [];
  try {
    const dirStat = await stat(dir);
    if (cache && cache.dir === dir && cache.mtimeMs === dirStat.mtimeMs) {
      return cache.skills;
    }
    const entries = await readdir(dir);
    const summaries: CallSkillSummary[] = [];
    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue;
      try {
        const raw = JSON.parse(await readFile(join(dir, entry), 'utf8')) as SkillFileShape;
        const summary = toSummary(raw);
        if (summary) summaries.push(summary);
      } catch {
        // A single unreadable skill file never breaks the catalog.
      }
    }
    summaries.sort((a, b) => a.id.localeCompare(b.id));
    cache = { dir, mtimeMs: dirStat.mtimeMs, skills: summaries };
    return summaries;
  } catch {
    return cache?.skills ?? [];
  }
}

/** One full call-skill playbook (null when unknown or unreadable). */
export async function getCallSkill(id: string): Promise<CallSkillDetail | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,120}$/.test(id)) return null; // also blocks path traversal
  const dir = callSkillsDir();
  const file = join(dir, `${id}.json`);
  if (!existsSync(file)) return null;
  try {
    const raw = JSON.parse(await readFile(file, 'utf8')) as SkillFileShape;
    const summary = toSummary(raw);
    if (!summary) return null;
    return {
      ...summary,
      whenToUse: text(raw.context?.when_to_use, 800) || null,
      preconditions: stringList(raw.context?.preconditions, 12),
      principles: stringList(raw.principles, 16),
    };
  } catch {
    return null;
  }
}

/** Fold a call-skill playbook into a voice-mission task brief. */
export async function applyCallSkillToTask(task: string, skillId: string): Promise<string> {
  const skill = await getCallSkill(skillId);
  if (!skill) return task;
  const lines = [
    task,
    '',
    `— Call playbook: ${skill.name} (${skill.id}) —`,
    skill.whenToUse ? `When to use: ${skill.whenToUse}` : '',
    skill.preconditions.length > 0 ? `Preconditions: ${skill.preconditions.join(' ')}` : '',
    skill.principles.length > 0
      ? `Operating principles:\n${skill.principles.map((p) => `- ${p}`).join('\n')}`
      : '',
  ];
  return lines.filter((line) => line !== '').join('\n').slice(0, 8000);
}
