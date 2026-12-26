/**
 * Atomic Mail — per-agent client
 * ===============================
 * Native port of `vendor/atomic-mail-agentic/ts/src/lib/agent/session/agent-session.ts`
 * semantics, one instance PER AGENT:
 *
 *   - credential dir `.atomicmail-agents/<slug>/` (mode 0600, gitignored)
 *     holding credentials.json + session.jwt + capability.jwt
 *   - in-memory + on-disk JWT cache: session (1 h TTL), capability (2 min TTL)
 *   - PoW login only when the cached session expires — auth is expensive
 *     (~30-60 s CPU per proof-of-work), so cached sessions keep day-to-day
 *     mail operations fast
 *   - every account has its OWN rate-limit bucket; nothing is shared
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { fetchCapability, performPoWAndSession } from './auth';
import { findCredentialBackup, saveCredentialBackup } from './backup';
import { resolveApiUrl, resolveAuthUrl, resolveScryptSalt } from './constants';
import { decodeJwtPayload, isCapabilityExpired, isSessionExpired } from './jwt';
import {
  fetchJmapSession,
  getJmapMessage,
  listJmapInbox,
  markJmapSeen,
  searchJmapMessages,
  sendJmapEmail,
  type EmailAddress,
  type FullMessage,
  type InboxMessageSummary,
  type JmapSessionInfo,
} from './jmap';
import { mailboxForAgent, type AgentMailboxSpec } from './agents';

export interface AgentCredentials {
  apiKey: string;
  inboxId: string;
  authUrl: string;
  apiUrl: string;
  scryptSalt: string;
  uploadUrl: string;
  downloadUrl: string;
  provisionedAt: string;
  agentSlug: string;
}

export interface RegisterResult {
  inbox: string;
  accountId: string;
  apiKey?: string;
  idempotent?: boolean;
}

export function agentCredentialDir(slug: string): string {
  const base =
    process.env.ATOMIC_MAIL_CREDENTIALS_DIR ||
    resolve(process.cwd(), '.atomicmail-agents');
  return join(base, slug);
}

function credentialPath(slug: string): string {
  return join(agentCredentialDir(slug), 'credentials.json');
}

function sessionPath(slug: string): string {
  return join(agentCredentialDir(slug), 'session.jwt');
}

function capabilityPath(slug: string): string {
  return join(agentCredentialDir(slug), 'capability.jwt');
}

/**
 * Structural validation barrier between untrusted Atomic Mail auth-server
 * responses and the on-disk credential store. Every value writeSecret
 * persists must be either (a) a compact JWS/JWE — 3 or 5 dot-separated
 * base64url segments (session.jwt / capability.jwt) — or (b) the flat
 * agent-credentials JSON object (primitive fields only), within a sane
 * size bound. Anything else (control bytes, HTML, oversized blobs, nested
 * structures) is rejected before it can reach the file system. Hardening
 * for CodeQL js/http-to-file-access — see worklog 2026-12-27 for the alert
 * disposition (validated, mode-0600, code-controlled paths).
 */
const MAX_PERSISTED_SECRET_BYTES = 64 * 1024;
const BASE64URL_SEGMENT = /^[A-Za-z0-9_-]+$/;

function persistableSecretString(contents: string): string {
  if (contents.length === 0 || contents.length > MAX_PERSISTED_SECRET_BYTES) {
    throw new Error('Refusing to persist empty or oversized secret material.');
  }
  const segments = contents.trim().split('.');
  if (
    (segments.length === 3 || segments.length === 5) &&
    segments.every(s => s.length > 0 && BASE64URL_SEGMENT.test(s))
  ) {
    return contents; // compact JWT (JWS 3-segment / JWE 5-segment)
  }
  if (contents.trim().startsWith('{')) {
    const parsed = JSON.parse(contents) as Record<string, unknown>;
    const flat = Object.values(parsed).every(
      v => v === null || ['string', 'number', 'boolean'].includes(typeof v),
    );
    if (!flat) {
      throw new Error('Credential JSON has nested values — refusing to persist.');
    }
    return contents; // flat credentials JSON
  }
  throw new Error(
    'Secret material is neither a compact JWT nor a credentials JSON — refusing to persist.',
  );
}

async function writeSecret(path: string, contents: string): Promise<void> {
  const persistable = persistableSecretString(contents);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, persistable, { mode: 0o600 });
}

async function tryRead(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf-8');
  } catch {
    return undefined;
  }
}

/**
 * Load one agent's credentials: local file first; when the local store is
 * missing (fresh environment rebuild), transparently restore from the
 * encrypted database backup and re-materialise the local file — so mail
 * operations self-heal without a re-provision (a re-signup would 409:
 * usernames are permanently taken on the Atomic Mail service).
 */
export async function loadCredentials(slug: string): Promise<AgentCredentials | undefined> {
  const raw = await tryRead(credentialPath(slug));
  if (raw) {
    try {
      return JSON.parse(raw) as AgentCredentials;
    } catch {
      return undefined;
    }
  }
  try {
    const restored = await findCredentialBackup(slug);
    if (!restored?.apiKey) return undefined;
    await writeSecret(credentialPath(slug), JSON.stringify(restored, null, 2) + '\n');
    console.warn(
      `[atomicmail] local credential store was empty — restored '${slug}' from the encrypted DB backup.`,
    );
    return restored;
  } catch {
    // Backup unavailable (table missing / DB unreachable) — behave like before.
    return undefined;
  }
}

export class AtomicMailClient {
  readonly slug: string;
  readonly spec: AgentMailboxSpec;
  private readonly authUrl: string;
  private readonly apiUrl: string;
  private readonly scryptSalt: string;

  private apiKey: string | undefined;
  private inboxId: string | undefined;
  private sessionJWT: string | undefined;
  private capabilityJWT: string | undefined;
  private jmap: JmapSessionInfo | undefined;

  constructor(slug: string, spec?: AgentMailboxSpec) {
    const resolved = spec ?? mailboxForAgent(slug);
    if (!resolved) {
      throw new Error(
        `No Atomic Mail mailbox registered for agent '${slug}'. See src/lib/atomicmail/agents.ts.`,
      );
    }
    this.slug = slug;
    this.spec = resolved;
    this.authUrl = resolveAuthUrl();
    this.apiUrl = resolveApiUrl();
    this.scryptSalt = resolveScryptSalt();
  }

  /** Build a client from persisted credentials (throws if not provisioned). */
  static async forAgent(slug: string): Promise<AtomicMailClient> {
    const client = new AtomicMailClient(slug);
    const creds = await loadCredentials(slug);
    if (!creds?.apiKey) {
      throw new Error(
        `Agent '${slug}' is not provisioned yet. Run scripts/atomicmail-provision.ts or POST /api/atomicmail/provision.`,
      );
    }
    client.apiKey = creds.apiKey;
    client.inboxId = creds.inboxId;
    client.sessionJWT = await tryRead(sessionPath(slug));
    client.capabilityJWT = await tryRead(capabilityPath(slug));
    return client;
  }

  get isProvisioned(): boolean {
    return this.apiKey !== undefined;
  }

  get inbox(): string | undefined {
    return this.inboxId;
  }

  /**
   * Register this agent's dedicated inbox (idempotent when the username
   * matches the existing credential). Solves one PoW (~30-60 s).
   */
  async register(): Promise<RegisterResult> {
    const existing = await loadCredentials(this.slug);
    if (existing?.apiKey && existing.inboxId) {
      const have = existing.inboxId.split('@')[0].toLowerCase();
      if (have === this.spec.username) {
        this.apiKey = existing.apiKey;
        this.inboxId = existing.inboxId;
        const accountId = await this.accountId();
        return { inbox: this.inboxId, accountId, idempotent: true };
      }
    }

    const result = await performPoWAndSession({
      authUrl: this.authUrl,
      scryptSalt: this.scryptSalt,
      username: this.spec.username,
    });
    if (!result.apiKey) {
      throw new Error('Signup did not return an apiKey — server-side issue.');
    }
    this.apiKey = result.apiKey;
    this.sessionJWT = result.sessionJWT;

    const capability = await fetchCapability(this.authUrl, this.sessionJWT);
    this.capabilityJWT = capability;
    const claims = decodeJwtPayload<{ inboxId?: string }>(capability);
    if (typeof claims.inboxId !== 'string' || claims.inboxId.length === 0) {
      throw new Error('Capability JWT missing inboxId claim after signup.');
    }
    this.inboxId = claims.inboxId;
    this.jmap = undefined;

    const accountId = await this.accountId();
    const jmap = this.jmap!;

    const creds: AgentCredentials = {
      apiKey: this.apiKey,
      inboxId: this.inboxId,
      authUrl: this.authUrl,
      apiUrl: this.apiUrl,
      scryptSalt: this.scryptSalt,
      uploadUrl: jmap.uploadUrl,
      downloadUrl: jmap.downloadUrl,
      provisionedAt: new Date().toISOString(),
      agentSlug: this.slug,
    };
    await writeSecret(credentialPath(this.slug), JSON.stringify(creds, null, 2) + '\n');
    await writeSecret(sessionPath(this.slug), this.sessionJWT!);
    await writeSecret(capabilityPath(this.slug), this.capabilityJWT!);
    // Break-glass durability: mirror the apiKey into the encrypted DB backup
    // so an environment rebuild can restore this account (see backup.ts).
    try {
      await saveCredentialBackup(creds);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[atomicmail] credential DB backup failed for '${this.slug}' (non-fatal): ${message.slice(0, 160)}`,
      );
    }
    return { inbox: this.inboxId, accountId, apiKey: this.apiKey };
  }

  /** Capability JWT for JMAP (cached; refreshed via the 1-hour session). */
  async getCapabilityToken(): Promise<string> {
    if (this.capabilityJWT && !isCapabilityExpired(this.capabilityJWT)) {
      return this.capabilityJWT;
    }
    await this.ensureSession();
    if (!this.sessionJWT) {
      throw new Error('Internal: ensureSession() left sessionJWT unset.');
    }
    const cap = await fetchCapability(this.authUrl, this.sessionJWT);
    this.capabilityJWT = cap;
    await writeSecret(capabilityPath(this.slug), cap);
    try {
      const claims = decodeJwtPayload<{ inboxId?: string }>(cap);
      if (typeof claims.inboxId === 'string' && claims.inboxId.length > 0) {
        this.inboxId = claims.inboxId;
      }
    } catch {
      // non-fatal
    }
    return cap;
  }

  private async ensureSession(): Promise<void> {
    if (this.sessionJWT && !isSessionExpired(this.sessionJWT)) {
      return;
    }
    if (!this.apiKey) {
      throw new Error(
        `Agent '${this.slug}' has no API key. Run register / provision first.`,
      );
    }
    const result = await performPoWAndSession({
      authUrl: this.authUrl,
      scryptSalt: this.scryptSalt,
      apiKey: this.apiKey,
    });
    this.sessionJWT = result.sessionJWT;
    this.capabilityJWT = undefined;
    this.jmap = undefined;
    await writeSecret(sessionPath(this.slug), this.sessionJWT);
  }

  private async jmapInfo(): Promise<JmapSessionInfo> {
    if (this.jmap) return this.jmap;
    const cap = await this.getCapabilityToken();
    const info = await fetchJmapSession(this.apiUrl, cap);
    this.jmap = info;
    return info;
  }

  async accountId(): Promise<string> {
    return (await this.jmapInfo()).accountId;
  }

  async postUrl(): Promise<string> {
    return (await this.jmapInfo()).postUrl;
  }

  // ── Mail operations (each JMAP call uses this agent's OWN tokens) ──

  async sendEmail(params: {
    to: EmailAddress[];
    subject: string;
    textBody: string;
    htmlBody?: string;
    cc?: EmailAddress[];
    bcc?: EmailAddress[];
    fromName?: string;
  }): Promise<{ emailId: string; submissionId: string; sentAt: string; from: string }> {
    const info = await this.jmapInfo();
    const cap = await this.getCapabilityToken();
    const fromAddress = this.fullInboxAddress();
    const result = await sendJmapEmail(info.postUrl, cap, {
      accountId: info.accountId,
      from: { email: fromAddress, name: params.fromName ?? this.spec.slug },
      to: params.to,
      cc: params.cc,
      bcc: params.bcc,
      subject: params.subject,
      textBody: params.textBody,
      htmlBody: params.htmlBody,
    });
    return { ...result, from: fromAddress };
  }

  /**
   * Full RFC5322 address of this agent's inbox. The capability JWT's
   * inboxId claim may carry only the local-part (`leadreach-kronos`), so
   * append the default (or ATOMIC_MAIL_INBOX_DOMAIN) domain when missing.
   */
  fullInboxAddress(): string {
    const inbox = this.inboxId ?? this.spec.email;
    const trimmed = inbox.trim();
    if (trimmed.includes('@')) return trimmed;
    const domain =
      (process.env.ATOMIC_MAIL_INBOX_DOMAIN || 'atomicmail.ai').replace(/^@+/, '');
    return `${trimmed}@${domain}`;
  }

  async readInbox(limit = 20): Promise<InboxMessageSummary[]> {
    const info = await this.jmapInfo();
    const cap = await this.getCapabilityToken();
    return listJmapInbox(info.postUrl, cap, info.accountId, limit);
  }

  async searchMessages(text: string, limit = 20): Promise<InboxMessageSummary[]> {
    const info = await this.jmapInfo();
    const cap = await this.getCapabilityToken();
    return searchJmapMessages(info.postUrl, cap, info.accountId, text, limit);
  }

  async getMessage(emailId: string): Promise<FullMessage | null> {
    const info = await this.jmapInfo();
    const cap = await this.getCapabilityToken();
    return getJmapMessage(info.postUrl, cap, info.accountId, emailId);
  }

  async markSeen(emailIds: string[]): Promise<number> {
    const info = await this.jmapInfo();
    const cap = await this.getCapabilityToken();
    return markJmapSeen(info.postUrl, cap, info.accountId, emailIds);
  }
}

// ── Process-level client cache: one client per agent, independent state ──

const clientCache = new Map<string, Promise<AtomicMailClient>>();

export function getClient(slug: string): Promise<AtomicMailClient> {
  const cached = clientCache.get(slug);
  if (cached) return cached;
  const p = AtomicMailClient.forAgent(slug);
  clientCache.set(slug, p);
  p.catch(() => clientCache.delete(slug));
  return p;
}

export function invalidateClient(slug: string): void {
  clientCache.delete(slug);
}
