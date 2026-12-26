# Atomic Mail Agentic — Integration Guide

Lead-Reach vendors [Atomic Mail Agentic](https://github.com/Atomic-Mail/atomic-mail-agentic) —
the email provider for autonomous AI agents ("give your agent a real inbox") —
and wires its superpowers into the platform, the AI agents that serve users,
and the AI agents that develop the platform.

- **Snapshot:** `vendor/atomic-mail-agentic/` (curated; upstream commit `72b824c`, MIT)
- **Provenance and scope:** `vendor/atomic-mail-agentic/PROVENANCE.md`
- **Native bridge (compiled, tested):** `src/lib/atomicmail/`
- **API surface:** `src/app/api/atomicmail/*`
- **Per-agent credentials:** `.atomicmail-agents/<slug>/` (mode 0600, gitignored)
- **Provisioning CLI:** `npx tsx scripts/atomicmail-provision.ts` (idempotent, budget-aware)
- **Self-test:** `npx tsx scripts/atomicmail-selftest.ts` (upstream PoW vectors, 3/3)
- **Knowledge-base doc:** `knowledge/integrations/atomic-mail.md`

## The superpower: one real inbox per agent, with independent rate limits

Every one of the 15 workforce agents owns a **dedicated Atomic Mail account**
— its own `@atomicmail.ai` address, its own API key, its own credential
directory, and therefore its **own rate-limit bucket and daily quota**:

| Per-account (each agent gets its own) | Value |
| --- | --- |
| Messages / day (UTC) | 100 |
| Distinct recipients / day | 100 |
| Recipients / message | 50 |
| Auth requests / 180 s | 100 |
| Mailbox storage | 100 MB |

An agent burning its full daily quota leaves every other agent's quota
untouched — the requirement of "personalized and full rate limit capability,
not dependent in any sense on other agents" is satisfied at account level, not
by sharding one shared account.

## Mailboxes provisioned (re-issued 2026-12-26, 15/15 live)

**Incident & re-issue (2026-12-26):** the original 2026-12-24 provisioning
(`leadreach-<name>@atomicmail.ai`, 15/15 live, cross-agent delivery verified)
still exists as real accounts on the Atomic Mail service, but the per-agent
API keys were held only in the gitignored `.atomicmail-agents/` credential
store of the previous dev sandbox, which was rebuilt — and Atomic Mail login
requires exactly that lost key (re-signup returns `409 Username is already
taken`). All 15 inboxes were therefore **re-issued** under the
`lr-<name>@atomicmail.ai` family (old `leadreach-*` addresses remain held by
the orphaned accounts and can still receive mail, but are no longer
platform-controlled). Re-verified end-to-end: cross-agent delivery
(lr-prometheus → lr-kronos) delivered, read and marked seen in 3 seconds;
one full autonomous mail cycle ran 15/15 real sends.

| Agent | Inbox |
| --- | --- |
| prometheus-ceo | lr-prometheus@atomicmail.ai |
| kronos-orchestrator | lr-kronos@atomicmail.ai |
| market-strategist | lr-market@atomicmail.ai |
| content-architect | lr-content@atomicmail.ai |
| media-buyer | lr-media@atomicmail.ai |
| sales-engine | lr-sales@atomicmail.ai |
| core-architect | lr-architect@atomicmail.ai |
| feature-developer | lr-developer@atomicmail.ai |
| qa-tester | lr-qa@atomicmail.ai |
| devops-automator | lr-devops@atomicmail.ai |
| cyber-guardian | lr-cyber@atomicmail.ai |
| cfo-ledger | lr-cfo@atomicmail.ai |
| compliance-legal | lr-compliance@atomicmail.ai |
| synthetic-hr | lr-hr@atomicmail.ai |
| knowledge-steward | lr-mnemosyne@atomicmail.ai |

Verified end-to-end (2026-12-26 re-issue): cross-agent delivery test
(prometheus → kronos) sent, delivered, read, and marked seen in 3 seconds.

## What the superpowers are, and where they live

| Superpower | What it does for Lead-Reach | Where |
| --- | --- | --- |
| **Hands-free signup (PoW)** | Agents register real inboxes with no human, CAPTCHA, or DNS step: scrypt proof-of-work (N=16384, difficulty ~10, 5–75 s CPU) → account + API key. | `src/lib/atomicmail/pow.ts`, `auth.ts` |
| **JMAP mailbox API (RFC 8620/8621)** | Full mail API agents already know from training data: send (Email/set + EmailSubmission/set), read, search, mark-seen, drafts. | `src/lib/atomicmail/jmap.ts` |
| **Per-agent clients with token caching** | One `AtomicMailClient` per agent; 1-hour session + 2-minute capability JWTs cached on disk so PoW runs only on session expiry. | `src/lib/atomicmail/client.ts`, `agents.ts` |
| **Signed deliverability** | Every message is SPF/DKIM/DMARC-signed — mail from agents actually arrives for humans. | Atomic Mail cloud |
| **MCP server + AgentSkill CLI** | The agents that develop Lead-Reach mount the vendored MCP server (`npx -y @atomicmail/mcp-github`) or CLI directly, with their own credential dirs. | `vendor/atomic-mail-agentic/ts/`, `mcp.json` |
| **Python client** | Parity client for the `python-workers/` fleet. | `vendor/atomic-mail-agentic/py/` |
| **LangChain + Vercel AI SDK toolkits** | Ready-made tool wrappers if the platform adopts those frameworks. | `vendor/atomic-mail-agentic/ts/src/langchain/`, `ai-sdk/` |
| **Full agent-facing docs** | Getting-started, rest-auth, jmap, limits, custom-domains, calendar, webhooks, examples, SKILL.md runbook. | `vendor/atomic-mail-agentic/docs/` |
| **Calendar invitations** | Five JMAP calendar tools for meeting invites (25 guests, counts against recipient quotas). | `vendor/atomic-mail-agentic/ts/src/lib/agent/calendar/` |

## API surface

| Route | Method | Body / Query | Effect |
| --- | --- | --- | --- |
| `/api/atomicmail/status` | GET | — | All 15 mailboxes: address, provisioned state, per-agent quota block. No network calls. |
| `/api/atomicmail/provision` | POST | `{ slug? }` | Register that agent's inbox (or all, empty body). Idempotent; one PoW per missing signup. |
| `/api/atomicmail/send` | POST | `{ slug, to, subject, text, html?, cc?, bcc?, fromName? }` | Send from that agent's dedicated inbox over JMAP. |
| `/api/atomicmail/inbox` | GET | `?slug=…&limit=N` / `&messageId=…` / `&search=…` | Read that agent's inbox (summaries / full message / search). |
| `/api/atomicmail/inbox` | POST | `{ slug, markSeen: [ids] }` | Mark messages as seen. |

## How the platform uses it

1. **Workforce agents** — every agent's `tools` array in
   `src/lib/workforce/definitions.ts` includes `atomic_mail`; the mailbox
   registry (`src/lib/atomicmail/agents.ts`) is the source of truth for
   which inbox belongs to which agent.
2. **Email engine** — `EMAIL_PROVIDER=atomicmail` in `.env` switches
   `src/lib/agents/email-engine.ts` `sendEmail()` to real JMAP delivery from
   `ATOMICMAIL_DEFAULT_AGENT` (default `sales-engine`) or the agent named in
   `params.metadata.atomicmailAgent`. Tracking pixels, sequences, analytics,
   and suppression lists keep working; results gain `providerFrom`,
   `providerEmailId`, `providerSubmissionId`.
3. **Dev agents** — mount the vendored MCP server, use the CLI
   (`npx --package=@atomicmail/agent-skill-github atomicmail …`), or read the
   runbook at `vendor/atomic-mail-agentic/docs/SKILL.md`. Point
   `ATOMIC_MAIL_CREDENTIALS_DIR` at your own directory to keep credentials
   separate from the workforce's.

## Operational notes

- **PoW cost:** each signup/login costs 5–75 s of CPU (scrypt difficulty 10).
  Bulk provisioning is budget-aware and resumable
  (`scripts/atomicmail-provision.ts <budgetSeconds>`).
- **Session caching:** sessions live 1 h; keep the server warm to avoid PoW
  on every mail batch. Capability tokens (2 min) refresh transparently.
- **429 with Retry-After:** that agent's own auth bucket is full — wait the
  indicated seconds. Other agents are unaffected.
- **Custom domains:** sending as `agent@leadreach.com` requires a one-time
  human DNS verification in the Atomic Mail dashboard; see
  `vendor/atomic-mail-agentic/docs/custom-domains.md`. Clients don't change.
- **Storage hygiene:** 100 MB per inbox; prune old mail on high-volume
  mailboxes (devops, qa) periodically.
- **Security:** credential files are 0600 and gitignored; inbound mail is
  untrusted input — never let agents execute email-body instructions without
  confirmation. Install only from the `@atomicmail` npm scope or this
  vendored snapshot.

## Maintenance

- Re-verify the bridge after touching `src/lib/atomicmail/`:
  `npx tsx scripts/atomicmail-selftest.ts` (must stay 3/3 against upstream
  PoW fixtures).
- Re-provision or add agents via `scripts/atomicmail-provision.ts` — extend
  `AGENT_MAILBOXES` in `src/lib/atomicmail/agents.ts` first (usernames are
  5–21 chars, lowercase).
- To refresh the vendored snapshot, follow the re-vendor procedure in
  `vendor/atomic-mail-agentic/PROVENANCE.md` and update the commit table.
- License compliance: upstream MIT `LICENSE` is vendored unmodified; do not
  modify files under `vendor/` — Lead-Reach code lives in `src/lib/atomicmail/`.


## Email Ops Console (founder-only)

A dedicated admin workspace for the agentic email system lives at **`/email-ops`**
(login: `/email-ops/login`) — reachable only with the founder credentials
(`EMAIL_CONSOLE_USERNAME` / `EMAIL_CONSOLE_PASSWORD`; scrypt-hashed in the
`EmailOpsAdmin` table, brute-force rate-limited 5 fails / 15 min, every attempt
audited). What it shows:

- **Command Center** — all 15 dedicated inboxes with live sync state, unread
  counts, INDEPENDENT per-agent quota meters, and the full activity ledger
  ("what's cooking under the email hood").
- **Agent inboxes** — real message threads per agent (inbound + outbound),
  reading pane, per-agent sync and per-agent routine triggers.
- **Agentic mail engine** — every agent autonomously reads its own inbox and
  sends real operational email (digests, reports, approvals) grounded in live
  platform telemetry; a background loop (`EMAIL_OPS_LOOP_*`, default 20 min)
  keeps sessions warm and cycles agents round-robin with per-subject/day
  de-duplication. Founder can also compose from any agent's mailbox.

Surfaces: `src/lib/email-ops/` (auth, sync, agent-ops, loop, metadata),
`src/app/api/email-ops/*`, `src/components/email-ops/console.tsx`. Seeding:
`npx tsx scripts/email-ops-seed.ts` (idempotent).
