/**
 * OpenMausBot superpowers for Lead-Reach — public surface
 * =======================================================
 * Curated surface over the vendored OpenMausBot snapshot
 * (vendor/openmausbot, upstream https://github.com/milind-soni/OpenMausBot,
 * Apache-2.0, commit c02f615). See vendor/openmausbot/PROVENANCE.md for what
 * is vendored and how to extend it.
 *
 * Bridges in this directory:
 *   skill-md.ts         — portable SKILL.md parse/validate/scan (upstream rules)
 *   skill-fit.ts        — word-share skill ranking (no model call)
 *   glm-endpoints.ts    — GLM Z.ai/BigModel endpoint map + AI provider ranking
 *   package-format.ts   — openmaus.package / BotMRR Markdown team playbooks
 *   vendored-skills.ts  — generated: the 12 built-in skills, embedded
 *   skill-sync.ts       — skills → AgentSkill DB + agent assignment
 *   team-install.ts     — team playbooks → WorkforceAgents + routines (paused)
 *   decision-routing.ts — Ask AI decision model (deterministic → LLM → lead)
 */

export * from './skill-md';
export * from './skill-fit';
export * from './glm-endpoints';
export * from './package-format';
export * from './skill-sync';
export * from './team-install';
export * from './decision-routing';

import { VENDORED_OPENMAUS_SKILLS } from './vendored-skills';

export const OPENMAUS_UPSTREAM = {
  repo: 'https://github.com/milind-soni/OpenMausBot.git',
  commit: 'c02f615769dfce9468d0ef84b2b26bee1ecacd49',
  commitDate: '2026-12-13',
  license: 'Apache-2.0',
  vendoredAt: 'vendor/openmausbot',
  description: 'The open-source Grok Bot alternative: your own team of AI bots, in a chat app.',
} as const;

/** The superpowers the vendored snapshot brings to Lead-Reach. */
export const OPENMAUS_CAPABILITIES = [
  { id: 'portable-skills', title: 'Portable agent skills (SKILL.md)', where: 'src/lib/openmaus/skill-md.ts', api: '/api/openmaus/skills/sync' },
  { id: 'skill-fit', title: 'Deterministic skill ranking (no model call)', where: 'src/lib/openmaus/skill-fit.ts', api: '/api/openmaus/routing' },
  { id: 'team-playbooks', title: 'One-file team install (openmaus.package / BotMRR Markdown)', where: 'src/lib/openmaus/package-format.ts', api: '/api/openmaus/teams/import' },
  { id: 'decision-model', title: 'Ask AI decision routing (deterministic → LLM → lead)', where: 'src/lib/openmaus/decision-routing.ts', api: '/api/openmaus/routing' },
  { id: 'glm-endpoints', title: 'GLM endpoint map + provider ranking', where: 'src/lib/openmaus/glm-endpoints.ts', api: '/api/openmaus/catalog' },
  { id: 'built-in-skills', title: `Built-in skills (${VENDORED_OPENMAUS_SKILLS.length} embedded)`, where: 'src/lib/openmaus/vendored-skills.ts', api: '/api/openmaus/catalog' },
] as const;
