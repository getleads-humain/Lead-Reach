/**
 * OpenMausBot skill sync — skills into the Lead-Reach AgentSkill registry
 * ======================================================================
 * Bridges the vendored OpenMausBot portable skills (and any SKILL.md the
 * user imports) into the platform's AgentSkill table, and assigns each
 * skill to the workforce agents it fits using the OpenMausBot skill-fit
 * word-share ranking (no model call — the same words always pick the same
 * skills, so an agent's list holds still between turns).
 *
 * Every imported skill is statically scanned with the OpenMausBot registry
 * audits (base64 blobs, curl|sh, invisible Unicode); warnings surface with
 * the skill, never silently reject.
 */

import { db } from '@/lib/db';
import type { AgentName } from '@/lib/types';

import { parseSkillMd, scanSkillTextWarnings, isSkillName } from './skill-md';
import { rankSkills } from './skill-fit';
import { VENDORED_OPENMAUS_SKILLS } from './vendored-skills';

export const OPENMAUS_SOURCE = 'openmausbot';
export const USER_SOURCE = 'user-import';

/** The Lead-Reach agent roster these skills can attach to. */
export const SKILL_AGENT_ROSTER: ReadonlyArray<{ agent: AgentName; about: string }> = [
  { agent: 'orchestrator', about: 'coordinate campaigns, delegate work to agents, plan multi-step workflows and approve actions' },
  { agent: 'prospect-discovery', about: 'find leads, discover prospects, search companies and build target lists' },
  { agent: 'data-enrichment', about: 'enrich lead records with contact data, firmographics, emails and phones' },
  { agent: 'web-research', about: 'research markets, competitors, people, companies, crawl websites and read pages' },
  { agent: 'lead-qualification', about: 'score and qualify leads, verify data accuracy and prioritize pipeline' },
  { agent: 'outreach-composer', about: 'compose outreach emails, sequences, social posts and personalized messages' },
  { agent: 'pipeline-manager', about: 'manage the sales pipeline, forecast, track deals and customer health' },
  { agent: 'report-generator', about: 'build reports, dashboards, KPI analytics and summarize data' },
];

export interface SkillInstallResult {
  name: string;
  installed: boolean;
  warnings: string[];
  assignedTo: AgentName[];
  error?: string;
}

function categoryOf(skill: { name: string; description: string }): string {
  const text = `${skill.name} ${skill.description}`.toLowerCase();
  if (/dashboard|report|chart|kpi|analytic|summar/.test(text)) return 'report';
  if (/social|post|email|outreach|message/.test(text)) return 'outreach';
  if (/search|research|crawl|read|discover/.test(text)) return 'search';
  if (/enrich|verify|data/.test(text)) return 'enrich';
  if (/deploy|publish|host|netlify|api|page|site/.test(text)) return 'manage';
  if (/phone|android|device|usb/.test(text)) return 'search';
  return 'manage';
}

/** The OpenMausBot skills that fit an agent's work, best first — as they are
 * named in the AgentSkill table (`openmaus-<name>`). */
export function skillsForAgent(agent: AgentName, limit = 4): string[] {
  const roster = SKILL_AGENT_ROSTER.find((entry) => entry.agent === agent);
  if (!roster) return [];
  return rankSkills(VENDORED_OPENMAUS_SKILLS, roster.about)
    .slice(0, limit)
    .map((skill) => `openmaus-${skill.name}`);
}

/** Which workforce agents a skill fits, best first. */
export function agentsForSkill(skill: { name: string; description: string }, limit = 3): AgentName[] {
  return rankSkills(SKILL_AGENT_ROSTER.map((entry) => ({ name: entry.agent, description: entry.about })), `${skill.name} ${skill.description}`)
    .slice(0, limit)
    .map((hit) => hit.name as AgentName);
}

async function upsertSkill(params: {
  agentName: AgentName;
  name: string;
  description: string;
  handler: string;
  prompt: string;
  category: string;
  source: string;
  tags?: string[];
  status?: string;
}): Promise<SkillInstallResult> {
  const assignedTo = agentsForSkill(params);
  const data = {
    displayName: params.name.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    description: params.description,
    category: params.category,
    handler: params.handler,
    prompt: params.prompt,
    channels: params.tags ? JSON.stringify(params.tags) : null,
    status: params.status ?? 'active',
    priority: 6,
  };
  const existing = await db.agentSkill.findFirst({
    where: { agentName: params.agentName, name: params.name },
    select: { id: true },
  });
  if (existing) {
    await db.agentSkill.update({ where: { id: existing.id }, data });
  } else {
    await db.agentSkill.create({ data: { agentName: params.agentName, name: params.name, ...data } });
  }
  return { name: params.name, installed: true, warnings: [], assignedTo };
}

/**
 * Sync the vendored OpenMausBot built-in skills into the AgentSkill table,
 * one skill per fitting agent (skill-fit ranking decides which agents carry
 * which skill). Idempotent — safe to run at startup or from the API.
 */
export async function syncVendoredSkills(): Promise<SkillInstallResult[]> {
  const results: SkillInstallResult[] = [];
  for (const skill of VENDORED_OPENMAUS_SKILLS) {
    const agents = agentsForSkill(skill);
    const targets = agents.length > 0 ? agents : (['orchestrator'] as AgentName[]);
    for (const agent of targets) {
      try {
        const result = await upsertSkill({
          agentName: agent,
          name: `openmaus-${skill.name}`,
          description: `[OpenMausBot] ${skill.description}`,
          handler: 'openmaus-skill-instructions',
          prompt: skill.body,
          category: categoryOf(skill),
          source: OPENMAUS_SOURCE,
          tags: skill.tags,
          status: 'active',
        });
        result.warnings = skill.warnings;
        results.push(result);
      } catch (err) {
        results.push({
          name: skill.name,
          installed: false,
          warnings: skill.warnings,
          assignedTo: agents,
          error: err instanceof Error ? err.message : 'unknown error',
        });
      }
    }
  }
  return results;
}

/**
 * Import one skill from SKILL.md text (user upload, GitHub folder, or a
 * package entry). Validates with the OpenMausBot rules, scans for red
 * flags, and installs it for the agents it fits.
 */
export async function importSkillFromText(raw: string, requestedAgent?: AgentName): Promise<SkillInstallResult> {
  if (raw.length > 256 * 1024) {
    return { name: '(unknown)', installed: false, warnings: [], assignedTo: [], error: 'SKILL.md is larger than 256 KB' };
  }
  const parsed = parseSkillMd(raw);
  if ('error' in parsed) {
    return { name: '(unknown)', installed: false, warnings: [], assignedTo: [], error: parsed.error };
  }
  if (!isSkillName(parsed.name)) {
    return { name: parsed.name, installed: false, warnings: [], assignedTo: [], error: 'invalid skill name' };
  }
  const warnings = scanSkillTextWarnings(raw, `${parsed.name}/SKILL.md`);
  const agent = requestedAgent ?? agentsForSkill(parsed)[0] ?? 'orchestrator';
  try {
    const result = await upsertSkill({
      agentName: agent,
      name: parsed.name,
      description: parsed.description,
      handler: 'openmaus-skill-instructions',
      prompt: parsed.body,
      category: categoryOf(parsed),
      source: USER_SOURCE,
      tags: parsed.tags,
      status: 'active',
    });
    result.warnings = warnings;
    return result;
  } catch (err) {
    return {
      name: parsed.name,
      installed: false,
      warnings,
      assignedTo: [agent],
      error: err instanceof Error ? err.message : 'unknown error',
    };
  }
}

/** Catalog of the vendored skills for UI/API listing (no DB access). */
export function vendoredSkillCatalog() {
  return VENDORED_OPENMAUS_SKILLS.map((skill) => ({
    name: skill.name,
    description: skill.description,
    license: skill.license,
    compatibility: skill.compatibility,
    tags: skill.tags ?? [],
    warnings: skill.warnings,
    files: skill.files.map((f) => f.path),
    assignedAgents: agentsForSkill(skill),
  }));
}
