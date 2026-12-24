/**
 * Atomic Mail integration for Lead-Reach
 * =======================================
 * Every workforce agent gets a REAL, dedicated `@atomicmail.ai` inbox:
 *
 *   - registered hands-free through scrypt proof-of-work (no human setup)
 *   - driven end-to-end over JMAP (RFC 8620/8621)
 *   - ONE ACCOUNT PER AGENT ⇒ per-agent API key, per-agent credential dir,
 *     per-agent rate-limit bucket (100 auth req / 180 s, 100 messages +
 *     100 recipients / day, 100 MB storage) — an agent's email capability is
 *     fully independent of every other agent's
 *
 * Vendored upstream snapshot: vendor/atomic-mail-agentic/ (commit 72b824c).
 * Native bridge modules:
 *   constants.ts — service URLs, PoW salt, documented quotas
 *   jwt.ts       — JWT decode + expiry helpers
 *   pow.ts       — scrypt proof-of-work solver
 *   auth.ts      — challenge → session → capability HTTP chain
 *   jmap.ts      — JMAP mail operations (send / inbox / search / mark seen)
 *   agents.ts    — the 15 workforce agent → mailbox registry
 *   client.ts    — per-agent AtomicMailClient with token caching
 */

export * from './constants';
export * from './jwt';
export * from './agents';
export {
  AtomicMailClient,
  getClient,
  invalidateClient,
  loadCredentials,
  agentCredentialDir,
  type AgentCredentials,
  type RegisterResult,
} from './client';
export {
  fetchJmapSession,
  jmapRequest,
  sendJmapEmail,
  listJmapInbox,
  searchJmapMessages,
  getJmapMessage,
  markJmapSeen,
  type EmailAddress,
  type FullMessage,
  type InboxMessageSummary,
  type JmapSessionInfo,
  type SendEmailParams,
  type SendEmailResult,
} from './jmap';
export {
  fetchChallenge,
  exchangeSession,
  fetchCapability,
  performPoWAndSession,
  type ChallengeInfo,
  type SessionResponse,
} from './auth';
export { solvePow, type PowSolution } from './pow';
export { authorizedAtomicMail } from './guard';
