/**
 * Email Ops Console — Founder Authentication
 * ============================================
 * Dedicated admin/founder-only gate for the agentic email workspace
 * (`/email-ops`). Completely independent from the Supabase user auth that
 * the rest of the platform uses: this layer guards the machine mailboxes of
 * the 15-agent AI workforce and must only ever be reachable by the founder.
 *
 *  - Credentials: seeded from EMAIL_CONSOLE_USERNAME / EMAIL_CONSOLE_PASSWORD
 *    (see .env.example; documented founder defaults apply when unset) and
 *    stored scrypt-hashed in EmailOpsAdmin — the plaintext never touches
 *    the database.
 *  - Sessions: opaque 256-bit tokens in an HttpOnly cookie; only the
 *    sha256 hash is persisted (EmailOpsSession), so sessions are revocable
 *    server-side and survive restarts without exposing bearer material.
 *  - Brute-force resistance: in-memory sliding window limit per identity
 *    (5 failed attempts / 15 min) plus scrypt hashing cost on every check.
 */

import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

import { db } from '@/lib/db';

export const EMAIL_OPS_COOKIE = 'lr_emailops_session';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const SESSION_REFRESH_THRESHOLD_MS = 6 * 60 * 60 * 1000; // refresh past half-life

const SCRYPT_KEYLEN = 64;
const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

/** Founder credentials (override via env; documented defaults). */
function configuredCredentials(): { username: string; password: string } {
  const username = (process.env.EMAIL_CONSOLE_USERNAME || 'admin-leadreach').trim().toLowerCase();
  const password = process.env.EMAIL_CONSOLE_PASSWORD || 'Khyati@2012';
  return { username, password };
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password.normalize('NFKC'), salt, SCRYPT_KEYLEN).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const candidate = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// ── Admin seeding ─────────────────────────────────────────────────────────────

/**
 * Idempotently ensure the founder admin row exists (hashing the configured
 * credentials). Safe to call on every login attempt; re-seeds nothing when
 * the username already exists.
 */
export async function ensureFounderAdmin(): Promise<{ username: string; id: string }> {
  const { username, password } = configuredCredentials();
  const existing = await db.emailOpsAdmin.findUnique({ where: { username } });
  if (existing) return { username: existing.username, id: existing.id };

  const salt = randomBytes(16).toString('hex');
  const admin = await db.emailOpsAdmin.create({
    data: {
      username,
      displayName: 'Founder — LeadReach',
      role: 'founder',
      passwordHash: hashPassword(password, salt),
      passwordSalt: salt,
    },
  });
  return { username: admin.username, id: admin.id };
}

// ── Login rate limiting (per username, sliding window, in-memory) ─────────────

interface AttemptRecord {
  times: number[];
}
const loginAttempts = new Map<string, AttemptRecord>();

function pruneWindow(record: AttemptRecord, now: number): void {
  record.times = record.times.filter((t) => now - t < ATTEMPT_WINDOW_MS);
}

function isLockedOut(username: string): { locked: boolean; retryInMs?: number } {
  const record = loginAttempts.get(username);
  if (!record) return { locked: false };
  const now = Date.now();
  pruneWindow(record, now);
  if (record.times.length >= MAX_FAILED_ATTEMPTS) {
    const oldest = record.times[0];
    return { locked: true, retryInMs: ATTEMPT_WINDOW_MS - (now - oldest) };
  }
  return { locked: false };
}

function registerFailure(username: string): void {
  const record = loginAttempts.get(username) ?? { times: [] };
  record.times.push(Date.now());
  loginAttempts.set(username, record);
}

function clearFailures(username: string): void {
  loginAttempts.delete(username);
}

// ── Sessions ──────────────────────────────────────────────────────────────────

export interface FounderSession {
  adminId: string;
  username: string;
  displayName: string;
  role: string;
  expiresAt: Date;
}

export async function createSession(
  admin: { id: string; username: string; displayName: string; role: string },
  meta: { ip?: string; userAgent?: string },
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.emailOpsSession.create({
    data: {
      adminId: admin.id,
      tokenHash: sha256(token),
      expiresAt,
      ip: meta.ip?.slice(0, 120),
      userAgent: meta.userAgent?.slice(0, 250),
    },
  });
  return { token, expiresAt };
}

/** Validate a raw session token → session payload (or null when invalid). */
export async function resolveSession(token: string | undefined): Promise<FounderSession | null> {
  if (!token) return null;
  const record = await db.emailOpsSession.findUnique({
    where: { tokenHash: sha256(token) },
    include: { admin: true },
  });
  if (!record || record.revokedAt || record.expiresAt.getTime() <= Date.now()) return null;

  // Sliding refresh: extend once past half-life.
  const now = Date.now();
  if (record.expiresAt.getTime() - now < SESSION_REFRESH_THRESHOLD_MS) {
    const expiresAt = new Date(now + SESSION_TTL_MS);
    await db.emailOpsSession.update({
      where: { id: record.id },
      data: { expiresAt, lastSeenAt: new Date() },
    });
    record.expiresAt = expiresAt;
  } else {
    await db.emailOpsSession
      .update({ where: { id: record.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
  }

  return {
    adminId: record.admin.id,
    username: record.admin.username,
    displayName: record.admin.displayName,
    role: record.admin.role,
    expiresAt: record.expiresAt,
  };
}

export async function revokeSession(token: string | undefined): Promise<void> {
  if (!token) return;
  await db.emailOpsSession.updateMany({
    where: { tokenHash: sha256(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Read the session from the request cookie inside a route handler / RSC. */
export async function currentSession(): Promise<FounderSession | null> {
  const jar = await cookies();
  return resolveSession(jar.get(EMAIL_OPS_COOKIE)?.value);
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true as const,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  };
}

// ── Login / logout ────────────────────────────────────────────────────────────

export interface LoginResult {
  ok: boolean;
  error?: string;
  retryInMs?: number;
  session?: { token: string; expiresAt: Date; username: string; displayName: string };
}

export async function login(
  usernameInput: string,
  password: string,
  meta: { ip?: string; userAgent?: string },
): Promise<LoginResult> {
  const username = usernameInput.trim().toLowerCase();
  const lock = isLockedOut(username);
  if (lock.locked) {
    return {
      ok: false,
      error: 'Too many failed attempts — try again in a few minutes.',
      retryInMs: lock.retryInMs,
    };
  }

  const { username: configuredUsername } = configuredCredentials();
  await ensureFounderAdmin();

  const admin = await db.emailOpsAdmin.findUnique({ where: { username } });
  const valid =
    admin !== null &&
    username === configuredUsername &&
    verifyPassword(password, admin.passwordSalt, admin.passwordHash);

  if (!valid) {
    registerFailure(username);
    await db.emailOpsLog
      .create({
        data: {
          agentSlug: 'system',
          action: 'login-failed',
          summary: `Failed login attempt for '${username}'`,
          status: 'error',
        },
      })
      .catch(() => undefined);
    return { ok: false, error: 'Invalid username or password.' };
  }

  clearFailures(username);
  const { token, expiresAt } = await createSession(admin, meta);
  await db.emailOpsAdmin.update({
    where: { id: admin.id },
    data: { lastLoginAt: new Date() },
  });
  await db.emailOpsLog.create({
    data: {
      agentSlug: 'system',
      action: 'login',
      summary: `Founder session opened for '${admin.username}'`,
      detail: JSON.stringify({ ip: meta.ip ?? null }),
      status: 'ok',
    },
  });

  return {
    ok: true,
    session: {
      token,
      expiresAt,
      username: admin.username,
      displayName: admin.displayName,
    },
  };
}
