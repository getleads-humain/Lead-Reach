/**
 * Generates src/lib/openmaus/vendored-skills.ts — the embedded catalog of the
 * OpenMausBot built-in skills vendored at vendor/openmausbot/skills/.
 *
 * Every SKILL.md is validated with the OpenMausBot ported rules (name,
 * description, size) and statically scanned for the three registry red flags.
 * Run after adding or changing skills under vendor/:
 *
 *   npx tsx scripts/gen-openmaus-catalog.ts
 */

import * as fs from 'fs';
import * as path from 'path';

import { parseSkillMd, scanSkillTextWarnings } from '../src/lib/openmaus/skill-md';

const ROOT = path.resolve(__dirname, '..');
const SKILLS_DIR = path.join(ROOT, 'vendor', 'openmausbot', 'skills');
const OUT = path.join(ROOT, 'src', 'lib', 'openmaus', 'vendored-skills.ts');

interface Entry {
  name: string;
  description: string;
  license?: string;
  compatibility?: string;
  tags?: string[];
  warnings: string[];
  instructions: string;
  files: Array<{ path: string; content: string }>;
}

function main(): void {
  const entries: Entry[] = [];
  const problems: string[] = [];

  const dirs = fs.readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const dir of dirs) {
    const skillPath = path.join(SKILLS_DIR, dir, 'SKILL.md');
    if (!fs.existsSync(skillPath)) {
      problems.push(`${dir}: no SKILL.md`);
      continue;
    }
    const raw = fs.readFileSync(skillPath, 'utf8');
    const parsed = parseSkillMd(raw);
    if ('error' in parsed) {
      problems.push(`${dir}: ${parsed.error}`);
      continue;
    }
    if (parsed.name !== dir) {
      problems.push(`${dir}: folder name must equal frontmatter name "${parsed.name}"`);
      continue;
    }
    // Side files (references, small text assets) travel with the skill.
    const files: Array<{ path: string; content: string }> = [];
    for (const item of fs.readdirSync(path.join(SKILLS_DIR, dir), { withFileTypes: true })) {
      if (!item.isFile() || item.name === 'SKILL.md') continue;
      if (item.name === 'manifest.json') continue; // upstream UI metadata, not portable content
      const content = fs.readFileSync(path.join(SKILLS_DIR, dir, item.name), 'utf8');
      files.push({ path: item.name, content });
    }
    entries.push({
      name: parsed.name,
      description: parsed.description,
      license: parsed.license,
      compatibility: parsed.compatibility,
      tags: parsed.tags,
      warnings: scanSkillTextWarnings(raw, `${dir}/SKILL.md`),
      instructions: raw,
      files,
    });
  }

  const banner = `/**
 * GENERATED FILE — do not edit by hand.
 * Embedded catalog of the OpenMausBot built-in skills vendored at
 * vendor/openmausbot/skills/ (upstream https://github.com/milind-soni/OpenMausBot,
 * Apache-2.0, commit c02f615). Regenerate with:
 *   npx tsx scripts/gen-openmaus-catalog.ts
 */

import type { ParsedSkill } from './skill-md';

export interface VendoredSkill extends ParsedSkill {
  /** Static scan warnings from the OpenMausBot registry audits. */
  warnings: string[];
  /** Reference / asset files that travel beside SKILL.md. */
  files: Array<{ path: string; content: string }>;
}

export const VENDORED_OPENMAUS_SKILLS: readonly VendoredSkill[] = [
`;

  const lines = entries.map((e) => {
    const obj: Record<string, unknown> = {
      name: e.name,
      description: e.description,
      body: e.instructions,
      warnings: e.warnings,
      files: e.files,
    };
    if (e.license) obj.license = e.license;
    if (e.compatibility) obj.compatibility = e.compatibility;
    if (e.tags) obj.tags = e.tags;
    return `  ${JSON.stringify(obj)},`;
  }).join('\n');

  const out = `${banner}${lines}\n];\n`;
  fs.writeFileSync(OUT, out);
  console.log(`[gen-openmaus-catalog] wrote ${entries.length} skills to src/lib/openmaus/vendored-skills.ts`);
  for (const p of problems) console.warn(`[gen-openmaus-catalog] skipped: ${p}`);
  if (problems.length) process.exitCode = 1;
}

main();
