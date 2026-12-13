/**
 * Appends an "OpenMausBot Portable Skills" section to each workforce agent's
 * skill.md, listing exactly the OpenMausBot skills installed for that agent
 * in the AgentSkill registry (with descriptions and where their full
 * instructions live). Idempotent: skips agents whose file already has the
 * section marker.
 *
 * Run: npx tsx scripts/annotate-openmaus-skills.ts
 */

import * as fs from 'fs';
import * as path from 'path';

import { db } from '../src/lib/db';

const AGENT_LABELS: Record<string, string> = {
  'report-generator': 'Echo — Report Generator',
  'outreach-composer': 'Wordsmith — Outreach Composer',
  'web-research': 'Scout — Web Research',
  'data-enrichment': 'Vertex — Data Enrichment',
  'lead-qualification': 'Judge — Lead Qualification',
  'orchestrator': 'Atlas — Orchestrator',
  'prospect-discovery': 'Hunter — Prospect Discovery',
  'pipeline-manager': 'Pulse — Pipeline Manager',
};

const AGENT_DIRS: Record<string, string> = {
  'report-generator': 'report-generator',
  'outreach-composer': 'outreach-composer',
  'web-research': 'web-research',
  'data-enrichment': 'data-enrichment',
  'lead-qualification': 'lead-qualification',
  'orchestrator': 'orchestrator',
};

const MARKER = '## OpenMausBot Portable Skills';

async function main(): Promise<void> {
  const skills = await db.agentSkill.findMany({
    where: { name: { startsWith: 'openmaus-' }, status: 'active' },
    select: { agentName: true, name: true, description: true },
    orderBy: { name: 'asc' },
  });

  const catalog = await db.agentSkill.findMany({
    where: { name: { startsWith: 'openmaus-' } },
    select: { name: true, agentName: true, description: true },
  });
  void catalog;

  const byAgent = new Map<string, Array<{ name: string; description: string }>>();
  for (const skill of skills) {
    const list = byAgent.get(skill.agentName) ?? [];
    list.push({ name: skill.name.replace('openmaus-', ''), description: skill.description.replace(/^\[OpenMausBot\]\s*/, '') });
    byAgent.set(skill.agentName, list);
  }

  let updated = 0;
  for (const [agent, list] of byAgent) {
    const dir = AGENT_DIRS[agent];
    if (!dir || !list.length) continue;
    const file = path.resolve(__dirname, '..', 'agents', dir, 'skill.md');
    if (!fs.existsSync(file)) continue;
    const current = fs.readFileSync(file, 'utf8');
    if (current.includes(MARKER)) {
      console.log(`[annotate] ${agent}: section already present, skipped`);
      continue;
    }
    const section = `\n\n---\n\n${MARKER}\n\n> Portable skills from the vendored OpenMausBot snapshot (upstream https://github.com/milind-soni/OpenMausBot, Apache-2.0, vendored at \`vendor/openmausbot/\`). Full instructions for each skill are stored in the \`AgentSkill\` registry (handler \`openmaus-skill-instructions\`) and in the embedded catalog \`src/lib/openmaus/vendored-skills.ts\`. See \`docs/openmausbot-integration.md\`.\n\n| Skill | What it does |\n|---|---|\n${list.map((s) => `| \`openmaus-${s.name}\` | ${s.description} |`).join('\n')}\n\n**How to load one:** these skills travel as SKILL.md text — read the skill's \`prompt\` field from the AgentSkill registry (or \`vendor/openmausbot/skills/${'<skill>'}/SKILL.md\`) and follow it as the task playbook. Import more with \`POST /api/openmaus/skills/import { markdown }\`; install a whole team from one file with \`POST /api/openmaus/teams/import\`.\n`;
    fs.writeFileSync(file, current.trimEnd() + section);
    updated += 1;
    console.log(`[annotate] ${AGENT_LABELS[agent] ?? agent}: added ${list.length} portable skills`);
  }
  console.log(`[annotate] updated ${updated} agent skill docs`);
}

main().catch((err) => {
  console.error('[annotate] failed:', err);
  process.exit(1);
});
