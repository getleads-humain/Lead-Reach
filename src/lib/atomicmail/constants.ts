/**
 * Atomic Mail — Constants
 * ========================
 * Mirrors `vendor/atomic-mail-agentic/ts/src/lib/core/consts.ts` (upstream
 * commit 72b824c) so the native bridge and the vendored client stay
 * byte-compatible on the proof-of-work salt and the service base URLs.
 *
 * Atomic Mail is an email provider for autonomous agents: each signup mints a
 * real `@atomicmail.ai` inbox over JMAP (RFC 8620/8621) gated by a
 * scrypt proof-of-work. Every inbox belongs to its own account, therefore
 * every inbox has its OWN independent rate-limit and sending quotas.
 */

/** Production auth-service base URL (challenge → session → capability). */
export const DEFAULT_AUTH_URL = 'https://auth.atomicmail.ai';

/** Production JMAP / API base URL (session discovery + method calls). */
export const DEFAULT_API_URL = 'https://api.atomicmail.ai';

/**
 * Fixed proof-of-work scrypt salt. The auth-service passes this string
 * (UTF-8 bytes of the hex text, NOT decoded binary) to `scrypt` as the
 * `salt` argument; all PoW clients must use the same value.
 */
export const DEFAULT_POW_SCRYPT_SALT_HEX =
  '0b980734412c292d6549110276b604ab1dea4883bd460d77d1b984adf8bca083';

/** scrypt parameters used by the PoW puzzle (upstream agent-pow.ts). */
export const POW_SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;

/** Byte length of each PoW scrypt digest. */
export const POW_HASH_BYTES = 64;

/** Session JWT TTL (upstream: 1 hour). Refresh margin below. */
export const SESSION_SAFETY_MARGIN_MS = 60_000;

/** Capability JWT TTL (upstream: 2 minutes). Refresh margin below. */
export const CAPABILITY_SAFETY_MARGIN_MS = 20_000;

/** JMAP URNs (RFC 8620/8621). */
export const JMAP_CORE_URN = 'urn:ietf:params:jmap:core';
export const JMAP_MAIL_URN = 'urn:ietf:params:jmap:mail';
export const JMAP_SUBMISSION_URN = 'urn:ietf:params:jmap:submission';

/**
 * Documented per-account quotas (docs/limits.md, open alpha):
 * each AGENT owns its own account, so each agent enjoys these quotas
 * independently — never shared with any other agent.
 */
export const ACCOUNT_QUOTAS = {
  /** Recipients (to + cc + bcc) allowed in a single message. */
  recipientsPerMessage: 50,
  /** Distinct recipients allowed per UTC day. */
  recipientsPerDay: 100,
  /** Messages allowed per UTC day. */
  messagesPerDay: 100,
  /** Auth-service requests per 180-second window (RateLimit header). */
  authRequestsPerWindow: 100,
  authWindowSeconds: 180,
  /** Mailbox storage. */
  storageMb: 100,
  /** Max inboxes owned by one account — irrelevant here: one account per agent. */
  inboxesPerAccount: 10,
  /** Single upload / attachment cap. */
  attachmentMb: 1,
} as const;

/** Environment overrides (ATOMIC_MAIL_*), mirroring upstream conventions. */
export function resolveAuthUrl(): string {
  return (process.env.ATOMIC_MAIL_AUTH_URL || DEFAULT_AUTH_URL).replace(/\/+$/, '');
}

export function resolveApiUrl(): string {
  return (process.env.ATOMIC_MAIL_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');
}

export function resolveScryptSalt(): string {
  return process.env.ATOMIC_MAIL_SCRYPT_SALT || DEFAULT_POW_SCRYPT_SALT_HEX;
}
