/**
 * OpenMausBot team install — portable playbooks into the Lead-Reach platform
 * ==========================================================================
 * Installs a parsed `openmaus.package` / BotMRR Markdown team playbook
 * (from https://botmrr.io, https://github.com/milind-soni/openmausbot-teams,
 * or any file the user pastes) as real platform objects:
 *
 *   package agents  → WorkforceAgent rows (slug `openmaus-<pkg>-<key>`)
 *   package skills  → AgentSkill rows (validated + scanned, then attached)
 *   package routines → AgentCronJob rows (ALWAYS paused, like upstream:
 *                      file imports never arrive enabled)
 *   rooms/playbooks → stored as agent config metadata for the orchestrator
 *
 * Security rules kept from upstream: no chat history, secrets, model choices
 * or computers travel in a package; routines arrive paused; connections
 * stay off until approved.
 */

import { db } from '@/lib/db';
import type { AgentName } from '@/lib/types';

import { parsePackageDocument, type PackageDocument, type PackageRoutineSchedule } from './package-format';
import { importSkillFromText } from './skill-sync';
import { agentsForSkill } from './skill-sync';

export interface TeamInstallSummary {
  packageId: string;
  name: string;
  version: string;
  outcomes: string[];
  agentsInstalled: number;
  skillsInstalled: number;
  routinesInstalled: number;
  skillWarnings: string[];
  skipped: Array<{ item: string; reason: string }>;
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'team';
}

function cronOf(schedule: PackageRoutineSchedule): { schedule: string; type: string; timezone?: string } | null {
  if (schedule.type === 'cron') return { schedule: schedule.expression, type: 'cron', timezone: schedule.timeZone };
  if (schedule.type === 'once') return { schedule: new Date(schedule.at).toISOString(), type: 'one_time' };
  if (schedule.type === 'interval') return { schedule: `every_${schedule.minutes}_min`, type: 'fixed_rate' };
  return null;
}

/** Parse + install a team playbook (Markdown text or JSON document). */
export async function installTeamPackage(input: string | Record<string, unknown>): Promise<TeamInstallSummary> {
  const document: PackageDocument = parsePackageDocument(input as never);
  return installParsedTeam(document);
}

/** Install an already-parsed package. */
export async function installParsedTeam(pkg: PackageDocument): Promise<TeamInstallSummary> {
  const def = pkg.package;
  const summary: TeamInstallSummary = {
    packageId: def.id,
    name: def.name,
    version: def.release,
    outcomes: def.outcomes,
    agentsInstalled: 0,
    skillsInstalled: 0,
    routinesInstalled: 0,
    skillWarnings: [],
    skipped: [],
  };
  const teamSlug = `openmaus-${slugify(def.id)}`;

  // 1. Package skills → AgentSkill (each attached to the agents it fits)
  const skillNameByKey = new Map<string, string>();
  for (const entry of def.skills?.entries ?? []) {
    const result = await importSkillFromText(entry.instructions);
    if (!result.installed) {
      summary.skipped.push({ item: `skills/${entry.name}`, reason: result.error ?? 'invalid skill' });
      continue;
    }
    summary.skillsInstalled += 1;
    summary.skillWarnings.push(...result.warnings);
    skillNameByKey.set(entry.name, result.name);
  }

  // 2. Package agents → WorkforceAgent
  for (const agent of def.agents) {
    const slug = `${teamSlug}-${slugify(agent.key)}`;
    const agentSkills = (agent.skills ?? []).map((s) => skillNameByKey.get(s) ?? s);
    const existing = await db.workforceAgent.findUnique({ where: { slug }, select: { id: true } });
    const data = {
      name: agent.name,
      role: def.team?.name ?? def.category,
      department: def.category,
      description: agent.description ?? agent.title ?? `${agent.name} (from OpenMausBot package ${def.id})`,
      persona: agent.soul ?? null,
      skills: JSON.stringify(agentSkills),
      expertise: JSON.stringify(agentSkills.map((s) => s.replace(/^openmaus-/, '').replace(/-/g, ' '))),
      systemPrompt: agent.soul ?? null,
      config: JSON.stringify({
        source: 'openmausbot-package',
        package: def.id,
        packageRelease: def.release,
        agentKey: agent.key,
        title: agent.title ?? null,
        playbooks: agent.playbooks ?? [],
        rooms: (def.rooms ?? []).filter((room) => room.members.includes(agent.key)).map((room) => ({ key: room.key, name: room.name, lead: room.lead === agent.key })),
        teamBrief: def.team?.brief ?? null,
        outcomes: def.outcomes,
      }),
    };
    if (existing) {
      await db.workforceAgent.update({ where: { id: existing.id }, data });
    } else {
      await db.workforceAgent.create({ data: { slug, ...data } });
    }
    summary.agentsInstalled += 1;
  }

  // 3. Package routines → AgentCronJob, ALWAYS paused (upstream rule:
  //    "Connections remain off until you approve them, routines arrive paused")
  for (const routine of def.routines ?? []) {
    const cron = cronOf(routine.schedule);
    if (!cron) {
      summary.skipped.push({ item: `routines/${routine.key}`, reason: 'unsupported schedule type' });
      continue;
    }
    await db.agentCronJob.create({
      data: {
        agentName: routine.agent,
        name: `${def.id}: ${routine.name}`,
        description: `OpenMausBot routine ${routine.key} (imported paused)`,
        schedule: cron.schedule,
        scheduleType: cron.type,
        timezone: cron.timezone ?? 'UTC',
        taskType: 'coordinate',
        taskInput: JSON.stringify({ prompt: routine.prompt, package: def.id, routineKey: routine.key, runOn: routine.runOn, durationMinutes: routine.durationMinutes }),
        status: 'paused',
      },
    });
    summary.routinesInstalled += 1;
  }

  return summary;
}

/** List installed OpenMausBot package agents (for the catalog API). */
export async function listInstalledPackageAgents() {
  const agents = await db.workforceAgent.findMany({
    where: { slug: { startsWith: 'openmaus-' } },
    select: { id: true, name: true, slug: true, role: true, department: true, description: true, createdAt: true },
    take: 200,
  });
  return agents;
}

/** Validate only — the review screen before installing (upstream "Add to OpenMausBot" review). */
export function reviewTeamPackage(input: string | Record<string, unknown>) {
  const pkg = parsePackageDocument(input as never);
  const def = pkg.package;
  return {
    packageId: def.id,
    name: def.name,
    tagline: def.tagline,
    summary: def.summary,
    category: def.category,
    author: def.author,
    license: def.license,
    outcomes: def.outcomes,
    setupMinutes: def.setupMinutes,
    team: def.team ?? null,
    agents: def.agents.map((agent) => ({
      key: agent.key,
      name: agent.name,
      title: agent.title ?? null,
      description: agent.description ?? null,
      skills: agent.skills ?? [],
      approval: agent.approval ?? 'ask',
    })),
    rooms: def.rooms ?? [],
    routines: (def.routines ?? []).map((routine) => ({
      key: routine.key,
      name: routine.name,
      agent: routine.agent,
      runOn: routine.runOn,
      // Routines always arrive paused from a file import.
      enabledAfterInstall: false,
    })),
    skills: (def.skills?.entries ?? []).map((entry) => ({ name: entry.name, description: entry.description })),
    connections: (def.connections ?? []).map((connection) => ({
      key: connection.key,
      label: connection.label,
      reason: connection.reason,
      transport: connection.mcp.transport,
      // Connections stay off until approved.
      enabledAfterInstall: false,
    })),
  };
}

export { agentsForSkill };
