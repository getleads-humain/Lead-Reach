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

import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';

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
    checksum: createHash('sha256').update(plaintext).digest('hex'),
  };
}

/** Verify + open a sealed backup (throws on any tampering). */
function unseal(cipherText: string): string {
  const [ivB64, tagB64, ciphertextB64] = cipherText.split('.');
  if (!ivB64 || !tagB64 || !ciphertextB64) {
    throw new Error('Malformed credential backup (iv/tag/ciphertext segments missing).');
  }
  const decipher = createDecipheriv('aes-256-gcm', backupKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextB64, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

function fullEmail(inboxId: string): string {
  return inboxId.includes('@') ? inboxId : `${inboxId}@${DEFAULT_DOMAIN}`;
}

/** Persist (upsert) one agent's sealed credentials to the database. */
export async function saveCredentialBackup(creds: AgentCredentials): Promise<void> {
  const plaintext = JSON.stringify(creds);
  const { cipherText, checksum } = seal(plaintext);
  const provisionedAt = new Date(creds.provisionedAt);
  await db.atomicMailBackup.upsert({
    where: { slug: creds.agentSlug },
    create: {
      slug: creds.agentSlug,
      email: fullEmail(creds.inboxId),
      cipherText,
      checksum,
      provisionedAt,
    },
    update: { email: fullEmail(creds.inboxId), cipherText, checksum, provisionedAt },
  });
}

/** Fetch + open one agent's sealed credentials (null when none stored). */
export async function findCredentialBackup(slug: string): Promise<AgentCredentials | null> {
  const row = await db.atomicMailBackup.findUnique({ where: { slug } });
  if (!row) return null;
  const plaintext = unseal(row.cipherText);
  const checksum = createHash('sha256').update(plaintext).digest('hex');
  if (checksum !== row.checksum) {
    throw new Error(`Credential backup checksum mismatch for '${slug}' — refusing to use it.`);
  }
  return JSON.parse(plaintext) as AgentCredentials;
}
