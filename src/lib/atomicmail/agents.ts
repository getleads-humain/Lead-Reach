/**
 * Atomic Mail — Agent Mailbox Registry
 * =====================================
 * Maps every Lead-Reach workforce agent to its OWN dedicated Atomic Mail
 * account (username → `lrx2-<name>@atomicmail.ai`).
 *
 * DESIGN GUARANTEE — independent rate limits:
 * Each agent registers a SEPARATE Atomic Mail account with its OWN API key
 * and its OWN credential directory (`.atomicmail-agents/<slug>/`). Atomic
 * Mail rate limits and quotas are enforced PER ACCOUNT:
 *   - auth: 100 requests / 180 s per account
 *   - sending: 100 messages + 100 recipients / UTC day per account
 *   - storage: 100 MB per account
 * There is NO shared credential, NO shared token, and NO shared bucket
 * between any two agents — an agent's email capability is never throttled
 * by, or dependent on, another agent's usage.
 *
 * PROVENANCE (updated 2026-12-27): username-family history —
 *   1. `leadreach-<name>` (2026-12-24) — orphaned when a dev-environment
 *      rebuild wiped the gitignored credential store (Atomic Mail logins
 *      REQUIRE the saved apiKey; re-signup 409s — usernames are permanently
 *      taken).
 *   2. `lr-<name>` (2026-12-24) — orphaned the same way.
 *   3. `lrx-<name>` (2026-12-26) — provisioned WITH the encrypted database
 *      backup (backup.ts → AtomicMailBackup table), but a later environment
 *      rebuild RESET the local database together with the credential
 *      store, taking the tier-2 backup down with it.
 *   4. `lrx2-<name>` (2026-12-27) — this family, provisioned with a
 *      THREE-TIER backup ladder: local credential file → AtomicMailBackup
 *      table → encrypted Supabase Storage mirror (HTTPS 443, survives any
 *      local reset). loadCredentials() walks the ladder transparently, so
 *      no fifth family should ever be needed. Earlier families still exist
 *      on the Atomic Mail service but are unreachable (keys lost) — full
 *      mapping history in docs/atomic-mail-integration.md.
 */

export interface AgentMailboxSpec {
  /** Workforce agent slug (src/lib/workforce/definitions.ts). */
  slug: string;
  /** Atomic Mail account username (local-part, 5-21 chars, lowercase). */
  username: string;
  /** Email address once provisioned. */
  email: string;
  /** What this mailbox is for. */
  purpose: string;
}

/** Username family — generation 4 (see file-header PROVENANCE). */
const USERNAME_FAMILY = 'lrx2';

function mailbox(slug: string, name: string, purpose: string): AgentMailboxSpec {
  const username = `${USERNAME_FAMILY}-${name}`;
  return {
    slug,
    username,
    email: `${username}@atomicmail.ai`,
    purpose,
  };
}

export const AGENT_MAILBOXES: AgentMailboxSpec[] = [
  mailbox('prometheus-ceo', 'prometheus', 'CEO-suite correspondence: board-style updates, strategy memos, executive escalations'),
  mailbox('kronos-orchestrator', 'kronos', 'Workflow orchestration notices: task handoffs, run reports, scheduling coordination'),
  mailbox('market-strategist', 'market', 'Market research outreach: analyst requests, positioning surveys, GTM intel gathering'),
  mailbox('content-architect', 'content', 'Content ops: editorial coordination, guest-post pitches, publication correspondence'),
  mailbox('media-buyer', 'media', 'Media buying: placement confirmations, vendor negotiation, campaign receipts'),
  mailbox('sales-engine', 'sales', 'Outbound prospecting and reply handling for the sales pipeline'),
  mailbox('core-architect', 'architect', 'Architecture reviews: design docs, RFC correspondence with platform engineers'),
  mailbox('feature-developer', 'developer', 'Development correspondence: patch review threads, dependency notices, changelog mail'),
  mailbox('qa-tester', 'qa', 'QA reporting: test summaries, regression alerts, release sign-off threads'),
  mailbox('devops-automator', 'devops', 'Ops notifications: deploy confirmations, incident updates, cron job reports'),
  mailbox('cyber-guardian', 'cyber', 'Security ops: vulnerability advisories, audit correspondence, incident response mail'),
  mailbox('cfo-ledger', 'cfo', 'Finance correspondence: invoice exchange, budget approvals, spend reports'),
  mailbox('compliance-legal', 'compliance', 'Legal & compliance: regulatory notices, policy correspondence, contract routing'),
  mailbox('synthetic-hr', 'hr', 'People ops: onboarding sequences, role assignments, workforce wellness round-robins'),
  mailbox('knowledge-steward', 'mnemosyne', 'Knowledge stewardship: research correspondence, source verification requests, digest delivery'),
];

export const AGENT_MAILBOX_MAP: Record<string, AgentMailboxSpec> = Object.fromEntries(
  AGENT_MAILBOXES.map((m) => [m.slug, m]),
);

export function mailboxForAgent(slug: string): AgentMailboxSpec | undefined {
  return AGENT_MAILBOX_MAP[slug];
}

/** Normalize + validate a username for Atomic Mail signup (5-21 chars). */
export function normalizeUsername(u: string): string {
  return u.trim().toLowerCase();
}

export function validateUsername(u: string): { ok: true; username: string } | { ok: false; error: string } {
  const username = normalizeUsername(u);
  if (username.length < 5 || username.length > 21) {
    return { ok: false, error: 'Username must be 5-21 characters.' };
  }
  if (!/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/.test(username)) {
    return { ok: false, error: 'Username may only contain lowercase letters, digits, dots and dashes.' };
  }
  return { ok: true, username };
}
