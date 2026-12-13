/**
 * OpenMausBot portable team/package format — Lead-Reach port
 * ==========================================================
 * Lean, faithful port of the "openmaus.package" validation gate from
 * OpenMausBot (upstream: https://github.com/milind-soni/OpenMausBot,
 * Apache-2.0, vendored at vendor/openmausbot/shared/package-format.ts,
 * commit c02f615).
 *
 * Reads exactly what Lead-Reach needs from a portable team playbook:
 *  - v2/v3 `openmaus.package` JSON documents
 *  - BotMRR Markdown playbooks (YAML frontmatter with `botmrr: 1`, the
 *    outcome-driven team format shared with Grok/Claude/ChatGPT —
 *    https://github.com/milind-soni/openmausbot-teams)
 *
 * Security rules kept from upstream: no chat history, no secrets, no model
 * choices, no computers; connections are credential SLOTS (https URL +
 * header names only); skills must start with SKILL.md frontmatter and pass
 * the static scan; unknown fields are stripped by zod.
 */

import { z } from 'zod';
import * as yaml from 'js-yaml';

import { isSkillName, parseSkillMd, scanSkillTextWarnings, SKILL_FILE_MAX_BYTES, DESCRIPTION_MAX } from './skill-md';

export const PACKAGE_FORMAT = 'openmaus.package';
/** The newest version this port reads. */
export const PACKAGE_VERSION = 3;
export const PACKAGE_V2_VERSION = 2;
/** Canonical UTF-8 bytes of the whole document. */
export const PACKAGE_MAX_BYTES = 4 * 1024 * 1024;
export const PACKAGE_MAX_SKILLS = 120, AGENT_MAX_SKILLS = 30, PACKAGE_MAX_CONNECTIONS = 20;
export const BOTMRR_MARKDOWN_VERSION = 1;
export const TEAM_BRIEF_MAX_BYTES = 24_000;
const BOTMRR_MARKDOWN_MAX_BYTES = 1_000_000;

export type PackageFormatErrorCode = 'not_a_package' | 'unsupported_version' | 'newer_version' | 'invalid' | 'too_large';

export class PackageFormatError extends Error {
  readonly code: PackageFormatErrorCode;
  constructor(code: PackageFormatErrorCode, message: string) {
    super(message);
    this.name = 'PackageFormatError';
    this.code = code;
  }
}

const encoder = new TextEncoder();
/** UTF-8 byte length, the unit every byte cap here is written in. */
export function utf8Bytes(value: string): number {
  return encoder.encode(value).length;
}

const requiredText = (max: number) =>
  z.string({ error: 'must be text' }).trim().min(1, { message: 'is required' }).max(max, { message: 'is too long' });
const optionalText = (max: number) =>
  z.union([z.string({ error: 'must be text' }), z.null(), z.undefined()])
    .transform((value) => value?.trim() || undefined)
    .refine((value) => value === undefined || value.length <= max, { message: 'is too long' })
    .optional();
const oneLine = (max: number) => requiredText(max).refine((v) => !/[\n\r]/.test(v), { message: 'must fit on one line' });

const key = requiredText(64).regex(/^[a-z0-9][a-z0-9_-]*$/, {
  message: 'may only contain lowercase letters, numbers, - and _',
});
const semver = z.string({ error: 'must be text' }).regex(/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/, {
  message: 'must be a version like 1.2.3',
});
const slug = requiredText(80).regex(/^[a-z0-9][a-z0-9-]*$/, { message: 'must be a lowercase slug' });
const skillName = requiredText(64).refine(isSkillName, { message: 'must be a lowercase skill name' });

/** A portable skill entry: SKILL.md text (with its frontmatter), never a script. */
const portableSkillSchema = z.object({
  name: skillName,
  description: requiredText(DESCRIPTION_MAX),
  source: optionalText(2_000).refine(
    (value) => value === undefined || !/^(?:[a-z]:[\\/]|[\\/]|\\\\|file:)/i.test(value),
    { message: 'must not be an absolute path' },
  ),
  license: optionalText(200),
  compatibility: optionalText(200),
  instructions: z.string({ error: 'must be text' })
    .min(1, { message: 'is required' })
    .refine((value) => utf8Bytes(value) <= SKILL_FILE_MAX_BYTES, { message: 'is too large' })
    .refine((value) => /^---\r?\n/.test(value), { message: 'must start with SKILL.md frontmatter' }),
});

const agentSchema = z.object({
  key,
  name: oneLine(100),
  title: optionalText(200),
  description: optionalText(4_000),
  /** Standing instructions ("soul"), capped like upstream. */
  soul: z.string({ error: 'must be text' }).refine((value) => utf8Bytes(value) <= TEAM_BRIEF_MAX_BYTES, {
    message: `standing instructions must be at most ${TEAM_BRIEF_MAX_BYTES} bytes`,
  }).optional(),
  approval: z.enum(['ask', 'auto'], { error: 'must be ask or auto' }).optional(),
  playbooks: z.array(key).max(40).optional(),
  skills: z.array(skillName).max(AGENT_MAX_SKILLS).optional(),
  connections: z.array(key).max(PACKAGE_MAX_CONNECTIONS).optional(),
  seed: z.object({
    memory: z.record(z.string(), z.string({ error: 'must be text' })),
  }).optional(),
});

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const packageRoutineScheduleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('cron'), expression: requiredText(256), timeZone: requiredText(100) }).strict(),
  z.object({ type: z.literal('once'), at: z.number().int() }),
  z.object({
    type: z.literal('interval'),
    minutes: z.number().int().min(1).max(60 * 24 * 7),
    start: z.string().regex(CLOCK_TIME, { message: 'must use HH:MM' }).optional(),
    end: z.string().regex(CLOCK_TIME, { message: 'must use HH:MM' }).optional(),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  }).strict(),
]);

const routineSchema = z.object({
  key,
  name: requiredText(80),
  agent: key,
  room: key.optional(),
  prompt: requiredText(20_000),
  runOn: z.enum(['maus', 'cloud']),
  schedule: packageRoutineScheduleSchema,
  durationMinutes: z.number().int().min(5).max(240),
  timeoutMinutes: z.number().int().min(1).max(1_440).optional(),
  overlap: z.enum(['skip', 'queue']).optional(),
  /** The publisher's intent. File imports always arrive paused. */
  enabledAfterInstall: z.boolean().optional(),
});

const playbookSchema = z.object({
  key,
  name: oneLine(120),
  description: optionalText(4_000),
});

const roomSchema = z.object({
  key,
  name: oneLine(80),
  purpose: optionalText(300),
  instructions: optionalText(24_000),
  lead: key.optional(),
  members: z.array(key).min(1).max(30),
});

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(hostname);
}

function parsedUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

const connKey = z.string({ error: 'must be text' }).regex(/^[a-z][a-z0-9_-]{0,27}$/, {
  message: 'must be 1-28 lowercase letters, numbers, - or _, starting with a letter',
});
const headerName = z.string({ error: 'must be text' }).regex(/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}$/, {
  message: 'must be a valid header name',
});

/** A credential SLOT: the address and the names of the values it needs. */
const connectionSchema = z.object({
  key: connKey,
  label: requiredText(100),
  reason: requiredText(240),
  mcp: z.object({
    transport: z.enum(['http', 'sse'], { error: 'must be http or sse; a package never carries a command to run' }),
    url: requiredText(2_000)
      .refine((value) => {
        const url = parsedUrl(value);
        return Boolean(url && (url.protocol === 'https:' || (url.protocol === 'http:' && isLoopbackHost(url.hostname))));
      }, { message: 'must be an https:// address (http:// only for this computer)' })
      .refine((value) => {
        const url = parsedUrl(value);
        return !url || (!url.username && !url.password);
      }, { message: 'must not contain a user name or password' }),
    valueNames: z.array(headerName).max(32).refine((names) => new Set(names.map((name) => name.toLowerCase())).size === names.length, {
      message: 'must not repeat a header',
    }),
  }),
});

export const packageDocumentSchema = z.object({
  format: z.literal(PACKAGE_FORMAT, { error: 'This is not an OpenMaus package' }),
  version: z.union([z.literal(PACKAGE_V2_VERSION), z.literal(PACKAGE_VERSION)], { error: 'Package version is not supported' }),
  package: z.object({
    id: slug,
    release: semver,
    name: requiredText(100),
    tagline: requiredText(160),
    summary: requiredText(2_000),
    notes: optionalText(4_000),
    category: requiredText(80),
    author: z.object({ name: requiredText(100), url: optionalText(500) }),
    license: requiredText(80),
    tags: z.array(requiredText(80)).max(30).optional(),
    outcomes: z.array(requiredText(240)).min(1).max(12),
    setupMinutes: z.number().int().min(1).max(240),
    requirements: z.record(z.string(), z.string()).optional(),
    team: z.object({
      name: requiredText(60),
      brief: z.string({ error: 'must be text' }).refine((value) => utf8Bytes(value) <= TEAM_BRIEF_MAX_BYTES, {
        message: `must be at most ${TEAM_BRIEF_MAX_BYTES} bytes`,
      }).optional(),
      leader: key.optional(),
    }).optional(),
    agents: z.array(agentSchema).max(200).default([]),
    rooms: z.array(roomSchema).max(30).optional(),
    routines: z.array(routineSchema).max(50).optional(),
    playbooks: z.array(playbookSchema).max(80).optional(),
    skills: z.object({
      version: z.literal(1),
      entries: z.array(portableSkillSchema).min(1).max(PACKAGE_MAX_SKILLS),
    }).optional(),
    connections: z.array(connectionSchema).max(PACKAGE_MAX_CONNECTIONS).optional(),
  }),
});

export type PackageDocument = z.output<typeof packageDocumentSchema>;
export type PackageDefinition = PackageDocument['package'];
export type PackageAgent = PackageDefinition['agents'][number];
export type PackageRoom = NonNullable<PackageDefinition['rooms']>[number];
export type PackageRoutine = NonNullable<PackageDefinition['routines']>[number];
export type PackagePlaybook = NonNullable<PackageDefinition['playbooks']>[number];
export type PackageSkill = NonNullable<PackageDefinition['skills']>['entries'][number];
export type PackageConnection = NonNullable<PackageDefinition['connections']>[number];
export type PackageRoutineSchedule = PackageRoutine['schedule'];

/** Every skill entry parsed + statically scanned: warnings never reject, the reviewer decides. */
export function packageSkillWarnings(pkg: PackageDefinition): string[] {
  return (pkg.skills?.entries ?? []).flatMap((entry) => scanSkillTextWarnings(entry.instructions, `skills/${entry.name}/SKILL.md`));
}

/** Agent keys referenced by rooms, routines and team.leader must exist. */
function checkReferences(pkg: PackageDefinition): void {
  const agents = new Set(pkg.agents.map((agent) => agent.key));
  if (pkg.team?.leader && !agents.has(pkg.team.leader)) {
    throw new PackageFormatError('invalid', `team.leader ${pkg.team.leader} is not one of the package's agents`);
  }
  for (const room of pkg.rooms ?? []) {
    for (const member of room.members) {
      if (!agents.has(member)) throw new PackageFormatError('invalid', `room ${room.key} names agent ${member}, which the package does not have`);
    }
    if (room.lead && !agents.has(room.lead)) {
      throw new PackageFormatError('invalid', `room ${room.key} names lead ${room.lead}, which the package does not have`);
    }
  }
  for (const routine of pkg.routines ?? []) {
    if (!agents.has(routine.agent)) throw new PackageFormatError('invalid', `routine ${routine.key} names agent ${routine.agent}, which the package does not have`);
    if (routine.room && !(pkg.rooms ?? []).some((room) => room.key === routine.room)) {
      throw new PackageFormatError('invalid', `routine ${routine.key} names room ${routine.room}, which the package does not have`);
    }
  }
  const connections = new Set((pkg.connections ?? []).map((c) => c.key));
  for (const agent of pkg.agents) {
    for (const conn of agent.connections ?? []) {
      if (!connections.has(conn)) throw new PackageFormatError('invalid', `agent ${agent.key} names connection ${conn}, which the package does not have`);
    }
  }
  const skillNames = new Set((pkg.skills?.entries ?? []).map((entry) => entry.name));
  for (const agent of pkg.agents) {
    for (const skill of agent.skills ?? []) {
      if (!skillNames.has(skill)) throw new PackageFormatError('invalid', `agent ${agent.key} names skill ${skill}, which the package does not carry`);
    }
  }
}

/** BotMRR Markdown: YAML frontmatter with `botmrr: 1`, the required
 * human-readable sections, and the package definition beside `botmrr`. */
function markdownDocument(markdown: string): unknown {
  if (markdown.length > PACKAGE_MAX_BYTES) throw new PackageFormatError('too_large', 'The package is too large');
  if (utf8Bytes(markdown) > BOTMRR_MARKDOWN_MAX_BYTES) throw new PackageFormatError('too_large', 'The bot playbook is too large');
  const frontmatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!frontmatter) throw new PackageFormatError('not_a_package', 'This Markdown is missing YAML frontmatter');
  let metadata: unknown;
  try {
    metadata = yaml.load(frontmatter[1]!);
  } catch {
    throw new PackageFormatError('not_a_package', 'This Markdown has invalid YAML frontmatter');
  }
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    throw new PackageFormatError('not_a_package', 'This Markdown is missing its BotMRR blueprint');
  }
  const { botmrr, ...definition } = metadata as Record<string, unknown>;
  if (botmrr !== BOTMRR_MARKDOWN_VERSION) throw new PackageFormatError('unsupported_version', 'BotMRR Markdown version is not supported');
  for (const heading of ['Activation', 'Mission', 'Outcomes', 'Connections', 'Team', 'Chief of Staff', 'Completion rule']) {
    if (!markdown.includes(`## ${heading}`)) throw new PackageFormatError('invalid', `This Markdown is missing its ${heading} section`);
  }
  return { format: PACKAGE_FORMAT, version: PACKAGE_V2_VERSION, package: definition };
}

/** True for a BotMRR Markdown string or an object that says it is a package. */
export function isPackageDocument(value: unknown): boolean {
  if (typeof value === 'string') return /^---\r?\n[\s\S]*?\bbotmrr:\s*1\b/m.test(value);
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) &&
    (value as { format?: unknown }).format === PACKAGE_FORMAT;
}

/** Parse one v2/v3 document (JSON object or BotMRR Markdown). */
export function parsePackageDocument(value: unknown): PackageDocument {
  const source = typeof value === 'string' ? markdownDocument(value) : value;
  if (utf8Bytes(JSON.stringify(source ?? '')) > PACKAGE_MAX_BYTES * 2) throw new PackageFormatError('too_large', 'The package is too large');
  const parsed = packageDocumentSchema.safeParse(source);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue ? issue.path.map(String).join('.') : '';
    throw new PackageFormatError('invalid', path ? `${path} ${issue?.message}` : 'This is not a valid package');
  }
  checkReferences(parsed.data.package);
  return parsed.data;
}

/** One package skill, parsed + statically scanned — or why it cannot install. */
export type PackageSkillParse =
  | { ok: true; name: string; description: string; body: string; warnings: string[] }
  | { ok: false; error: string };

/** Parsed skills of a package — ready to install (warnings never reject, the reviewer decides). */
export function packageSkills(pkg: PackageDefinition): PackageSkillParse[] {
  return (pkg.skills?.entries ?? []).map((entry): PackageSkillParse => {
    const parsed = parseSkillMd(entry.instructions);
    if ('error' in parsed) return { ok: false, error: `skills/${entry.name}: ${parsed.error}` };
    return {
      ok: true,
      name: parsed.name,
      description: parsed.description,
      body: parsed.body,
      warnings: scanSkillTextWarnings(entry.instructions, `skills/${entry.name}/SKILL.md`),
    };
  });
}
