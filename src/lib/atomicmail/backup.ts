/**
 * Atomic Mail — encrypted credential backup + restore (break-glass)
 * ==================================================================
 * The per-agent credential store (`.atomicmail-agents/<slug>/`, gitignored,
 * mode 0600) is the only place Atomic Mail apiKeys live — and it is wiped
 * every time the dev environment is rebuilt. Atomic Mail logins REQUIRE the
 * saved apiKey (a re-signup 409s because the username is already taken), so
 * losing that directory orphaned the agent mailboxes twice before this
 * module existed (the `leadreach-*` family on 2026-12-24, the `lr-*` family
 * on 2026-12-26).
 *
 * This module mirrors each agent's credentials.json into the durable,
 * Supabase-backed Prisma database, sealed with AES-256-GCM.
 * `loadCredentials()` in client.ts transparently restores from this backup
 * when the local store is missing — so a rebuilt environment self-heals
 * without re-provisioning and without ever touching another agent's
 * per-account rate-limit bucket.
 *
 * Threat-model note: ATOMICMAIL_BACKUP_KEY (env) is the preferred key
 * material. When unset, a deployment-constant key is derived so sandbox
 * rebuilds — which lose the .env file — can still recover (losing BOTH the
 * env file and the database would orphan the mailboxes again). This is an
 * explicit continuity trade-off for an internal ops console, documented in
 * docs/atomic-mail-integration.md.
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

import { db } from '@/lib/db';

import type { AgentCredentials } from './client';

const BACKUP_SALT = 'leadreach-atomicmail-backup-v1';
const DEFAULT_DOMAIN = 'atomicmail.ai';

/** 256-bit AES key from env-provided material (or the documented fallback). */
function backupKey(): Buffer {
  const material =
    process.env.ATOMICMAIL_BACKUP_KEY || 'leadreach-atomicmail-backup-default-v1';
  return scryptSync(material, BACKUP_SALT, 32);
}

interface SealedBackup {
  cipherText: string;
  /**
   * Integrity scheme tag ('aes-256-gcm'), not a digest: the GCM auth tag —
   * verified inside unseal() — IS the integrity check. Legacy rows store a
   * sha256-of-plaintext digest from an earlier seal format; it is no longer
   * written or verified (GCM already authenticates the ciphertext, and a
   * fast digest of secret material is both redundant and a CodeQL
   * js/insufficient-password-hash finding).
   */
  checksum: string;
}

/** AES-256-GCM seal → "base64(iv).base64(gcm-tag).base64(ciphertext)". */
function seal(plaintext: string): SealedBackup {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', backupKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    cipherText: [iv.toString('base64'), tag.toString('base64'), ciphertext.toString('base64')].join(
      '.',
    ),
    // The GCM auth tag is the integrity check — see SealedBackup.checksum.
    checksum: 'aes-256-gcm',
  };
}

/** Verify + open a sealed backup (throws on any tampering). */
function unseal(cipherText: string): string {
  const [ivB64, tagB64, ciphertextB64] = cipherText.split('.');
  if (!ivB64 || !tagB64 || !ciphertextB64) {
    throw new Error('Malformed credential backup (iv/tag/ciphertext segments missing).');
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', backupKey(), Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextB64, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    // final() throws on any bit-flip AND on a wrong ATOMICMAIL_BACKUP_KEY:
    // GCM authentication failed — which was the old checksum's only job.
    throw new Error(
      'Credential backup failed AES-256-GCM authentication (corrupted row or wrong ATOMICMAIL_BACKUP_KEY).',
    );
  }
}

function fullEmail(inboxId: string): string {
  return inboxId.includes('@') ? inboxId : `${inboxId}@${DEFAULT_DOMAIN}`;
}

/** Persist (upsert) one agent's sealed credentials to the database. */
export async function saveCredentialBackup(creds: AgentCredentials): Promise<void> {
  const plaintext = JSON.stringify(creds);
  const { cipherText, checksum } = seal(plaintext);
  const provisionedAt = new Date(creds.provisionedAt);
  const email = fullEmail(creds.inboxId);
  const row: SealedRow = {
    slug: creds.agentSlug,
    email,
    cipherText,
    checksum,
    provisionedAt: provisionedAt.toISOString(),
  };
  // Tier-2 (local AtomicMailBackup table): best-effort. A fresh environment
  // may not have run `prisma db push` yet — the table can be missing exactly
  // when a rebuild just happened, so this must never block the tier-3 write.
  try {
    await db.atomicMailBackup.upsert({
      where: { slug: creds.agentSlug },
      create: {
        slug: creds.agentSlug,
        email,
        cipherText,
        checksum,
        provisionedAt,
      },
      update: { email, cipherText, checksum, provisionedAt },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      `[atomicmail] credential DB backup failed for '${creds.agentSlug}' (non-fatal): ${message.slice(0, 160)}`,
    );
  }
  // Tier-3: also mirror the SAME sealed blob to Supabase Storage (HTTPS 443).
  // The local database itself has proven resettable by environment rebuilds
  // — Supabase is the one store that survives them. Non-fatal: a storage
  // hiccup must never fail a successful provision. Runs even when tier-2
  // failed, because THIS is the copy a future rebuild will restore from.
  try {
    await mirrorToSupabaseStorage(row);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      `[atomicmail] Supabase Storage mirror failed for '${creds.agentSlug}' (non-fatal): ${message.slice(0, 160)}`,
    );
  }
}

/** Fetch + open one agent's sealed credentials (null when none stored). */
export async function findCredentialBackup(slug: string): Promise<AgentCredentials | null> {
  // Tier-2 (local table) is best-effort: on a freshly rebuilt environment the
  // table may be missing — that is exactly when the tier-3 mirror matters.
  let row: { cipherText: string } | null = null;
  try {
    row = await db.atomicMailBackup.findUnique({
      where: { slug },
      select: { cipherText: true },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      `[atomicmail] credential DB backup lookup failed for '${slug}' (non-fatal): ${message.slice(0, 160)}`,
    );
  }
  if (row) {
    return unsealVerified(row.cipherText, slug);
  }
  // Tier-2 miss → try the Supabase Storage mirror (survives local DB resets).
  const mirrored = await restoreFromSupabaseStorage(slug);
  if (mirrored) {
    // Self-heal tier-2: write the restored row back into the local DB so the
    // next lookup is a fast local read.
    try {
      const plaintext = JSON.stringify(mirrored);
      const { cipherText, checksum } = seal(plaintext);
      await db.atomicMailBackup.upsert({
        where: { slug },
        create: {
          slug,
          email: fullEmail(mirrored.inboxId),
          cipherText,
          checksum,
          provisionedAt: new Date(mirrored.provisionedAt),
        },
        update: {
          email: fullEmail(mirrored.inboxId),
          cipherText,
          checksum,
          provisionedAt: new Date(mirrored.provisionedAt),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[atomicmail] tier-2 self-heal write failed for '${slug}' (non-fatal): ${message.slice(0, 160)}`,
      );
    }
    return mirrored;
  }
  return null;
}

/**
 * Open a sealed backup and structurally validate the restored credentials.
 * Integrity is enforced by the GCM auth tag (unseal); this check guards
 * against restoring a row sealed for a DIFFERENT agent into this slot.
 */
function unsealVerified(cipherText: string, slug: string): AgentCredentials {
  const creds = JSON.parse(unseal(cipherText)) as AgentCredentials;
  if (typeof creds?.apiKey !== 'string' || creds.apiKey.length === 0) {
    throw new Error(`Restored credential backup for '${slug}' has no apiKey — refusing to use it.`);
  }
  if (creds.agentSlug !== undefined && creds.agentSlug !== slug) {
    throw new Error(
      `Restored credential backup is for agent '${creds.agentSlug}', not '${slug}' — refusing to use it.`,
    );
  }
  return creds;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tier-3: encrypted Supabase Storage mirror (REST over HTTPS 443).
// The credential file (tier 1) and the AtomicMailBackup table (tier 2) are
// both LOCAL state — an environment rebuild has wiped or reset both before.
// The Supabase project is remote and survives every rebuild, and its Storage
// REST API is reachable from any sandbox (port 443, unlike Postgres 5432).
// Objects carry ONLY ciphertext + checksum — no plaintext secret ever leaves
// the seal. Requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
// (already part of the platform runtime); silently disabled when absent.
// ─────────────────────────────────────────────────────────────────────────────

const STORAGE_BUCKET = 'atomicmail-credential-backup';

interface SealedRow {
  slug: string;
  email: string;
  cipherText: string;
  checksum: string;
  provisionedAt: string;
}

function supabaseConfig(): { baseUrl: string; key: string } | null {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !key) return null;
  return { baseUrl: baseUrl.replace(/\/+$/, ''), key };
}

let bucketEnsured = false;

async function ensureBucket(cfg: { baseUrl: string; key: string }): Promise<void> {
  if (bucketEnsured) return;
  const res = await fetch(`${cfg.baseUrl}/storage/v1/bucket`, {
    method: 'POST',
    headers: jsonHeaders(cfg.key),
    body: JSON.stringify({
      name: STORAGE_BUCKET,
      id: STORAGE_BUCKET,
      public: false,
      file_size_limit: 10240,
      allowed_mime_types: ['application/json'],
    }),
  });
  // 201 created; 400/409 → already exists (same name). Anything else is a
  // real failure and will surface via the upload that follows.
  if (!res.ok && res.status !== 400 && res.status !== 409) {
    const body = await res.text();
    throw new Error(`bucket ensure HTTP ${res.status}: ${body.slice(0, 120)}`);
  }
  bucketEnsured = true;
}

function jsonHeaders(key: string): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
}

async function mirrorToSupabaseStorage(row: SealedRow): Promise<void> {
  const cfg = supabaseConfig();
  if (!cfg) return; // tier-3 disabled (no Supabase env) — documented, non-fatal
  await ensureBucket(cfg);
  const res = await fetch(
    `${cfg.baseUrl}/storage/v1/object/${STORAGE_BUCKET}/${encodeURIComponent(row.slug)}.json`,
    {
      method: 'POST',
      headers: { ...jsonHeaders(cfg.key), 'x-upsert': 'true' },
      body: JSON.stringify(row),
    },
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`storage mirror HTTP ${res.status}: ${body.slice(0, 120)}`);
  }
}

async function restoreFromSupabaseStorage(slug: string): Promise<AgentCredentials | null> {
  const cfg = supabaseConfig();
  if (!cfg) return null;
  const res = await fetch(
    `${cfg.baseUrl}/storage/v1/object/${STORAGE_BUCKET}/${encodeURIComponent(slug)}.json`,
    { headers: jsonHeaders(cfg.key) },
  );
  if (!res.ok) {
    if (res.status === 404 || res.status === 400) return null; // nothing mirrored
    const body = await res.text();
    throw new Error(`storage restore HTTP ${res.status}: ${body.slice(0, 120)}`);
  }
  const row = (await res.json()) as SealedRow;
  if (row?.slug !== slug || !row.cipherText || !row.checksum) return null;
  return unsealVerified(row.cipherText, slug);
}
