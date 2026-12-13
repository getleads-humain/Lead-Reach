/**
 * OpenMausBot SKILL.md format — Lead-Reach port
 * ==============================================
 * Faithful port of the portable SKILL.md reader from OpenMausBot
 * (upstream: https://github.com/milind-soni/OpenMausBot, Apache-2.0,
 * vendored at vendor/openmausbot/shared/skill-md.ts, commit c02f615).
 *
 * The same rules validate a skill wherever it is read: frontmatter name +
 * description, size caps, tag limits, and the three static security scan
 * warnings the public registry audits caught (base64 blobs, curl|sh pipes,
 * invisible Unicode). Pure text — no dependencies.
 */

/** Spec rule: lowercase alphanumerics with single hyphens, 1-64 chars,
 * folder name must equal it. The regex IS the traversal gate — no dots, no
 * slashes, no way to name a skill "..". */
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SKILL_NAME_MAX = 64;
export const DESCRIPTION_MAX = 1024;
/** One SKILL.md may be at most this large; the spec recommends <5k tokens. */
export const SKILL_FILE_MAX_BYTES = 256 * 1024;

export function isSkillName(name: string): boolean {
  return name.length >= 1 && name.length <= SKILL_NAME_MAX && SKILL_NAME.test(name);
}

export interface ParsedSkill {
  name: string;
  description: string;
  license?: string;
  compatibility?: string;
  /** Optional comma-separated frontmatter tags, normalized for browsing. */
  tags?: string[];
  /** Claude Code: the skill is only used when the person types `/name`, never offered to the model. */
  disableModelInvocation?: true;
  body: string;
}

/** Frontmatter booleans used by the Agent Skills / Claude Code convention (`true` / `yes` / `1`). */
export function isTruthyFrontmatterFlag(raw: string | undefined): boolean {
  const value = (raw ?? "").trim().toLowerCase();
  return value === "true" || value === "yes" || value === "1";
}

/** Browsing tags: lowercase slug-ish words, short enough for chip rows. */
const TAG_PATTERN = /^[a-z0-9][a-z0-9-]{0,23}$/;
export const SKILL_TAGS_MAX = 8;

export function parseSkillTags(raw: string | undefined): string[] | undefined {
  if (!raw) return undefined;
  const tags = [...new Set(
    raw.split(",").map((tag) => tag.trim().toLowerCase()).filter((tag) => TAG_PATTERN.test(tag)),
  )].slice(0, SKILL_TAGS_MAX);
  return tags.length > 0 ? tags : undefined;
}

/** Unwraps only a matched quote pair, per YAML: "…" unescapes \" \\ \n, '…' folds '' to '. */
function unquoteScalar(raw: string): string {
  const value = raw.trim();
  if (value.length >= 2) {
    const last = value.length - 1;
    if (value[0] === '"' && value[last] === '"') {
      let out = "";
      for (let i = 1; i < last; i += 1) {
        const c = value[i]!;
        if (c === "\\" && i + 1 < last) {
          const next = value[i + 1]!;
          if (next === '"' || next === "\\" || next === "n") {
            out += next === "n" ? "\n" : next;
            i += 1;
            continue;
          }
        }
        out += c;
      }
      return out;
    }
    if (value[0] === "'" && value[last] === "'") {
      return value.slice(1, -1).replace(/''/g, "'");
    }
  }
  return value;
}

/** Minimal frontmatter reader for the two required keys plus the ones we display.
 * Deliberately not a YAML engine: values are single-line strings in every
 * skill the spec's own examples show, and a parser that cannot evaluate
 * anchors or tags cannot be surprised by them. */
export function readSkillFrontmatter(raw: string): { fields: Record<string, string>; body: string } | null {
  // A byte order mark (Notepad, PowerShell) would hide the opening ---.
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return null;
  const fields: Record<string, string> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    fields[kv[1]!.toLowerCase()] = unquoteScalar(kv[2]!);
  }
  return { fields, body: match[2] ?? "" };
}

export function parseSkillMd(raw: string): ParsedSkill | { error: string } {
  const frontmatter = readSkillFrontmatter(raw);
  if (!frontmatter) return { error: "SKILL.md has no YAML frontmatter (--- block) at the top" };
  const { fields } = frontmatter;
  const name = fields.name ?? "";
  const description = fields.description ?? "";
  if (!isSkillName(name)) {
    return { error: `frontmatter name ${JSON.stringify(name)} is not a valid skill name (lowercase, hyphens, max ${SKILL_NAME_MAX})` };
  }
  if (!description || description.length > DESCRIPTION_MAX) {
    return { error: `frontmatter description is required and must be at most ${DESCRIPTION_MAX} characters` };
  }
  return {
    name,
    description,
    license: fields.license || undefined,
    compatibility: fields.compatibility || undefined,
    tags: parseSkillTags(fields.tags),
    ...(isTruthyFrontmatterFlag(fields["disable-model-invocation"]) ? { disableModelInvocation: true as const } : {}),
    body: frontmatter.body,
  };
}

/** Wire-stable ids for `scanSkillText` findings. */
export type SkillScanWarningCode = "base64-blob" | "curl-pipe-sh" | "invisible-unicode";

const SKILL_SCAN_WARNING_CODES: readonly SkillScanWarningCode[] = [
  "base64-blob",
  "curl-pipe-sh",
  "invisible-unicode",
];

export function isSkillScanWarningCode(value: string): value is SkillScanWarningCode {
  return (SKILL_SCAN_WARNING_CODES as readonly string[]).includes(value);
}

/** Static red flags before a human review. Presence is a warning shown in
 * the review screen, never a silent rejection — the reviewer decides. */
export function scanSkillText(raw: string): SkillScanWarningCode[] {
  const warnings: SkillScanWarningCode[] = [];
  const blob = /[A-Za-z0-9+/]{120,}={0,2}|[A-Za-z0-9+/]{60,}={0,2}(?:\r?\n[A-Za-z0-9+/]{1,}={0,2}(?=\r?\n|$))+/;
  if (blob.test(raw)) warnings.push("base64-blob");
  if (/\b(curl|wget)\b[^\n]{0,200}\|\s*(ba|z|da)?sh\b/.test(raw)) warnings.push("curl-pipe-sh");
  const invisible = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\uFEFF]/;
  if (invisible.test(raw)) warnings.push("invisible-unicode");
  return warnings;
}

/** Skill listings store warnings as `code` or `relative/path:code`. */
export function formatSkillScanWarning(code: SkillScanWarningCode, path?: string): string {
  return path ? `${path}:${code}` : code;
}

export function scanSkillTextWarnings(raw: string, path?: string): string[] {
  return scanSkillText(raw).map((code) => formatSkillScanWarning(code, path));
}

const SKILL_SCAN_WARNING_EN: Record<SkillScanWarningCode, string> = {
  "base64-blob": "contains a long base64-looking blob — a common wrapper for hidden instructions or payloads",
  "curl-pipe-sh": "pipes a download straight into a shell (curl|sh) — never enable without understanding why",
  "invisible-unicode": "contains invisible Unicode characters (zero-width or bidi controls) — text you cannot see",
};

export function parseSkillScanWarning(stored: string): { code: SkillScanWarningCode; path?: string } | { legacy: string } {
  const colon = stored.lastIndexOf(":");
  if (colon > 0) {
    const path = stored.slice(0, colon);
    const code = stored.slice(colon + 1);
    if (isSkillScanWarningCode(code)) return { path, code };
  }
  if (isSkillScanWarningCode(stored)) return { code: stored };
  return { legacy: stored };
}

/** English phrasing for model-facing tool results and logs. */
export function describeSkillScanWarning(stored: string): string {
  const parsed = parseSkillScanWarning(stored);
  if ("legacy" in parsed) return parsed.legacy;
  const text = SKILL_SCAN_WARNING_EN[parsed.code];
  return parsed.path ? `${parsed.path}: ${text}` : text;
}

export function describeSkillScanWarnings(stored: readonly string[]): string {
  if (!stored.length) return "";
  return `\n\nScan warnings:\n- ${stored.map(describeSkillScanWarning).join("\n- ")}`;
}
