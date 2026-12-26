/**
 * AgenticMail — constants
 * ========================
 * Shared constants for the AgenticMail comms bridge
 * (src/lib/agenticmail/*). Upstream semantics are documented in
 * vendor/agenticmail/packages/api/src/routes/{sms,phone}.ts.
 */

/** API prefix on the AgenticMail server (upstream mounts everything here). */
export const AGENTICMAIL_API_PATH = '/api/agenticmail';

/**
 * Account-name family for the 15 workforce agents on the AgenticMail
 * server. Kept distinct from the Atomic Mail username families
 * (lrx2-*) so the two mail systems never collide.
 */
export const ACCOUNT_FAMILY = 'lrxam';

/** E.164 phone format (what the AgenticMail SMS + phone layer requires). */
export const E164_RE = /^\+[1-9]\d{7,14}$/;

/** Upstream SMS body ceiling (~10 segments). */
export const SMS_MAX_CHARS = 1600;

/** Local ceiling for the voice-mission task brief. */
export const TASK_MAX_CHARS = 4000;

/** Upstream terminal phone-mission states — no further polling needed. */
export const TERMINAL_CALL_STATES: readonly string[] = ['completed', 'failed', 'cancelled'];

/** Default timeout for AgenticMail API calls. */
export const DEFAULT_TIMEOUT_MS = 15_000;

/** Shorter timeout for status/health probes (fail fast, console stays snappy). */
export const PROBE_TIMEOUT_MS = 6_000;
