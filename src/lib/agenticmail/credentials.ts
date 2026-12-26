/**
 * AgenticMail — per-agent credential sealing + provisioning
 * ==========================================================
 * The platform mints ONE AgenticMail agent account per workforce agent
 * (independent rate limits — see agents.ts). The upstream POST /accounts
 * response carries the agent's ak_ API key exactly once, so it is sealed
 * AES-256-GCM into the AgentCommsCredential table — the same proven
 * pattern as src/lib/atomicmail/backup.ts:
 *
 *   - key material: AGENTICMAIL_BACKUP_KEY (env) with a documented
 *     deployment-constant fallback (internal ops console trade-off,
 *     identical to the AtomicMailBackup threat model)
 *   - integrity: the GCM auth tag IS the integrity check — no fast
 *     digest of secret material (CodeQL js/insufficient-password-hash)
 *   - seal format: base64(iv).base64(gcm-tag).base64(ciphertext)
 *
 * AGENTICMAIL_AGENT_KEYS_JSON (env) is an ops escape hatch that maps
 * workforce slugs to externally-minted ak_ keys and takes precedence
 * over the sealed store.
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

import { db } from '@/lib/db';

import { AgenticMailClient, AgenticMailError } from './client';
import { commsForAgent } from './agents';

const SEAL_SALT = 'leadreach-agenticmail-backup-v1';

export interface CommsCredential {
  agentSlug: string;
  agentName: string;
  apiKey: string;
  email: string;
}

/** 256-bit AES key from env-provided material (or the documented fallback). */
function sealKey(): Buffer {
  const material =
    process.env.AGENTICMAIL_BACKUP_KEY || 'leadreach-agenticmail-backup-default-v1';
  return scryptSync(material, SEAL_SALT, 32);
}

/** AES-256-GCM seal → "base64(iv).base64(gcm-tag).base64(ciphertext)". */
function seal(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', sealKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString('base64'), tag.toString('base64'), ciphertext.toString('base64')].join('.');
}

/** Verify + open a sealed credential (throws on any tampering / wrong key). */
function unseal(cipherText: string): string {
  const [ivB64, tagB64, ciphertextB64] = cipherText.split('.');
  if (!ivB64 || !tagB64 || !ciphertextB64) {
    throw new Error('Malformed comms credential (iv/tag/ciphertext segments missing).');
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', sealKey(), Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextB64, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error(
      'Comms credential failed AES-256-GCM authentication (corrupted row or wrong AGENTICMAIL_BACKUP_KEY).',
    );
  }
}

// ── Env-key override (AGENTICMAIL_AGENT_KEYS_JSON) ─────────────────────

let envKeysCache: Record<string, string> | null = null;

function envKeys(): Record<string, string> {
  if (envKeysCache !== null) return envKeysCache;
  const raw = (process.env.AGENTICMAIL_AGENT_KEYS_JSON || '').trim();
  if (!raw) {
    envKeysCache = {};
    return envKeysCache;
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [slug, key] of Object.entries(parsed)) {
      if (typeof key === 'string' && key.startsWith('ak_')) out[slug] = key;
    }
    envKeysCache = out;
  } catch (error) {
    console.warn(
      '[agenticmail] AGENTICMAIL_AGENT_KEYS_JSON is set but not valid JSON — ignoring it:',
      error instanceof Error ? error.message : String(error),
    );
    envKeysCache = {};
  }
  return envKeysCache;
}

// ── Sealed store ────────────────────────────────────────────────────────

/** Persist (upsert) one agent's sealed credential to the database. */
export async function saveCommsCredential(cred: CommsCredential): Promise<void> {
  const cipherText = seal(cred.apiKey);
  // Best-effort: a fresh environment may not have run `prisma db push` yet.
  try {
    await db.agentCommsCredential.upsert({
      where: { slug: cred.agentSlug },
      create: {
        slug: cred.agentSlug,
        agentName: cred.agentName,
        email: cred.email,
        cipherText,
        provisionedAt: new Date(),
      },
      update: { agentName: cred.agentName, email: cred.email, cipherText, provisionedAt: new Date() },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      `[agenticmail] credential DB write failed for '${cred.agentSlug}' (non-fatal): ${message.slice(0, 160)}`,
    );
  }
}

/** Fetch + open one agent's credential (env override first, then sealed DB row). */
export async function findCommsCredential(slug: string): Promise<CommsCredential | null> {
  const envKey = envKeys()[slug];
  if (envKey) {
    const spec = commsForAgent(slug);
    return { agentSlug: slug, agentName: spec?.name ?? slug, apiKey: envKey, email: '' };
  }
  let row: { cipherText: string; agentName: string; email: string } | null = null;
  try {
    row = await db.agentCommsCredential.findUnique({
      where: { slug },
      select: { cipherText: true, agentName: true, email: true },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      `[agenticmail] credential DB lookup failed for '${slug}' (non-fatal): ${message.slice(0, 160)}`,
    );
  }
  if (!row) return null;
  const apiKey = unseal(row.cipherText);
  if (!apiKey.startsWith('ak_')) {
    throw new Error(`Restored comms credential for '${slug}' is not an ak_ key — refusing to use it.`);
  }
  return { agentSlug: slug, agentName: row.agentName, apiKey, email: row.email };
}

/** All workforce slugs with a stored credential (for status displays). */
export async function storedCredentialSlugs(): Promise<string[]> {
  try {
    const rows = await db.agentCommsCredential.findMany({ select: { slug: true } });
    return rows.map((row) => row.slug);
  } catch {
    return [];
  }
}

/**
 * Provision a workforce agent's AgenticMail account:
 *   1. already provisioned (sealed key present) → return it
 *   2. master key → POST /accounts {name} → seal + store the returned ak_ key
 * A 409 ("account already exists" server-side, no local key) is surfaced as an
 * actionable error — the founder resolves it by deleting the stale account
 * on the AgenticMail server or providing AGENTICMAIL_AGENT_KEYS_JSON.
 */
export async function provisionCommsAgent(slug: string): Promise<CommsCredential> {
  const spec = commsForAgent(slug);
  if (!spec) {
    throw new AgenticMailError(`Unknown workforce agent '${slug}' — no AgenticMail mapping.`);
  }
  const existing = await findCommsCredential(slug);
  if (existing) return existing;

  const master = AgenticMailClient.requireFromEnv();
  const account = await master.createAccount({
    name: spec.name,
    metadata: {
      ownerName: 'LeadReach',
      platform: 'leadreach',
      agentSlug: spec.slug,
      purpose: spec.purpose,
    },
  });
  if (!account.apiKey || !account.apiKey.startsWith('ak_')) {
    throw new AgenticMailError(
      `AgenticMail created account '${spec.name}' but returned no ak_ apiKey — cannot complete provisioning.`,
    );
  }
  const cred: CommsCredential = {
    agentSlug: slug,
    agentName: spec.name,
    apiKey: account.apiKey,
    email: account.email ?? '',
  };
  await saveCommsCredential(cred);
  return cred;
}

/** Client authenticated as a specific workforce agent (null when unprovisioned). */
export async function agentClientFor(slug: string, apiUrl?: string): Promise<AgenticMailClient | null> {
  const cred = await findCommsCredential(slug);
  if (!cred) return null;
  const base = apiUrl ?? (process.env.AGENTICMAIL_API_URL || '').trim().replace(/\/+$/, '');
  if (!base) return null;
  return new AgenticMailClient(base, cred.apiKey);
}
