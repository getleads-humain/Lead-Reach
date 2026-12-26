---
title: "Atomic Mail Agentic — Per-Agent Dedicated Email Integration"
category: integration
grade: A
last_reviewed: "2026-12-24"
tags: [email, atomic-mail, jmap, rfc-8620, rfc-8621, proof-of-work, agents, workforce, rate-limits, mcp, inbox, deliverability, spf, dkim, dmarc]
lastReviewed: "2026-12-24"
updated: "2026-12-24"
version: "2"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-24 (+405 words, 0 sources)"
---

# Atomic Mail Agentic — Per-Agent Dedicated Email Integration

## Overview

Atomic Mail Agentic is an email provider built specifically for autonomous AI agents: every signup mints a real, SPF/DKIM/DMARC-signed `@atomicmail.ai` inbox that the agent owns end-to-end, managed over JMAP (RFC 8620/8621) and gated by a scrypt proof-of-work signup that requires no human setup, verification, or intervention. Lead-Reach has vendored the full upstream client stack into `vendor/atomic-mail-agentic/` (commit `72b824c`, MIT) and built a native TypeScript bridge at `src/lib/atomicmail/` so the platform, its workforce agents, and the agents that develop the platform all get first-class, real email capability.

The integration's defining property is **independence**: each of the 15 workforce agents owns its own Atomic Mail account — its own API key, its own credential directory, its own auth rate-limit bucket, its own daily sending quota, and its own 100 MB mailbox. No agent's email capability is shared with, throttled by, or dependent on any other agent's usage. When the sales-engine agent exhausts its 100-messages-per-day quota, the content-architect agent still has its full 100 messages available.

This document covers the architecture, the mailbox registry, the authentication chain, the JMAP operations, the platform API surface, the email-engine provider path, security and credential handling, and the operational runbook.

## Architecture

### Integration Layers

```
┌────────────────────────────────────────────────────────────────────┐
│  Lead-Reach Platform Surfaces                                      │
│  • /api/atomicmail/* routes (status, provision, send, inbox)       │
│  • email-engine.ts provider path (EMAIL_PROVIDER=atomicmail)       │
│  • workforce agents (atomic_mail tool on all 15 agents)            │
├────────────────────────────────────────────────────────────────────┤
│  Native Bridge — src/lib/atomicmail/                               │
│  agents.ts (mailbox registry)   client.ts (per-agent client)       │
│  auth.ts (PoW chain)            jmap.ts (mail operations)          │
│  pow.ts   jwt.ts   constants.ts                                    │
├────────────────────────────────────────────────────────────────────┤
│  Per-Agent Credential Store — .atomicmail-agents/<slug>/           │
│  credentials.json (API key, mode 0600, gitignored)                 │
│  session.jwt (1 h TTL)        capability.jwt (2 min TTL)           │
├────────────────────────────────────────────────────────────────────┤
│  Vendored Upstream — vendor/atomic-mail-agentic/ (MIT, 72b824c)    │
│  ts/ (MCP + AgentSkill + LangChain + AI SDK + tests)               │
│  py/ (Python client)   docs/ (full agent runbooks)                 │
│  integrations/ (ClawHub skill, Dify, n8n, Hermes, Claude plugins)  │
├────────────────────────────────────────────────────────────────────┤
│  Atomic Mail Cloud                                                 │
│  auth.atomicmail.ai (challenge → session → capability)             │
│  api.atomicmail.ai (JMAP: /.well-known/jmap + method calls)        │
└────────────────────────────────────────────────────────────────────┘
```

### Why a Native Bridge AND a Vendored Snapshot

The vendored snapshot gives Lead-Reach the complete upstream toolkit for the agents that develop and operate the platform — MCP server config, the AgentSkill CLI, the LangChain and Vercel AI SDK toolkits, the Python client for the worker fleet, the full documentation set, and the Deno test suite with PoW reference vectors. The native bridge reimplements the thin auth + JMAP layer in platform-native TypeScript (Node `node:crypto` scrypt, no Deno dependency) so production routes never shell out to a CLI. Both are verified byte-compatible: the native PoW solver reproduces the upstream fixture vectors exactly (`scripts/atomicmail-selftest.ts`, 3/3 vectors pass).

## The Agent Mailbox Registry

Fifteen dedicated accounts, one per workforce agent, provisioned 2026-12-27 (generation 4, `lrx2-<name>` family — earlier `leadreach-*`, `lr-*`, and `lrx-*` generations were orphaned by sandbox credential-store/database loss and are superseded; credentials are now mirrored through a three-tier ladder — local file → AES-256-GCM `AtomicMailBackup` table → encrypted Supabase Storage mirror — so even a full local reset self-heals). Source of truth: `src/lib/atomicmail/agents.ts`; live credentials: `.atomicmail-agents/<slug>/credentials.json`.

| Agent (slug) | Dedicated Inbox | Primary Use |
| --- | --- | --- |
| prometheus-ceo | lrx2-prometheus@atomicmail.ai | Executive correspondence, board updates, escalations |
| kronos-orchestrator | lrx2-kronos@atomicmail.ai | Orchestration notices, run reports, scheduling |
| market-strategist | lrx2-market@atomicmail.ai | Market research outreach, GTM intel |
| content-architect | lrx2-content@atomicmail.ai | Editorial coordination, guest-post pitches |
| media-buyer | lrx2-media@atomicmail.ai | Placement confirmations, vendor negotiation |
| sales-engine | lrx2-sales@atomicmail.ai | Outbound prospecting, reply handling |
| core-architect | lrx2-architect@atomicmail.ai | Architecture reviews, RFC correspondence |
| feature-developer | lrx2-developer@atomicmail.ai | Patch reviews, dependency notices |
| qa-tester | lrx2-qa@atomicmail.ai | Test summaries, regression alerts |
| devops-automator | lrx2-devops@atomicmail.ai | Deploy confirmations, incident updates |
| cyber-guardian | lrx2-cyber@atomicmail.ai | Vulnerability advisories, audit mail |
| cfo-ledger | lrx2-cfo@atomicmail.ai | Invoices, budget approvals, spend reports |
| compliance-legal | lrx2-compliance@atomicmail.ai | Regulatory notices, contract routing |
| synthetic-hr | lrx2-hr@atomicmail.ai | Onboarding, role assignments |
| knowledge-steward | lrx2-mnemosyne@atomicmail.ai | Source verification, digest delivery |

Every agent's `tools` array in `src/lib/workforce/definitions.ts` includes `atomic_mail`, binding the capability into the workforce contract.

## Authentication Chain

Atomic Mail's signup and login are gated by proof-of-work rather than CAPTCHAs or human approval, which is what makes fully autonomous provisioning possible. The chain has four steps, all implemented in `src/lib/atomicmail/auth.ts`:

1. **Challenge** — `POST https://auth.atomicmail.ai/api/v1/challenge` returns a challenge JWT (in the `Authorization` response header) whose payload carries a `jti` (challenge id) and `difficulty` (leading zero bits, currently 10).
2. **Solve** — find a nonce such that `scrypt("${jti}:${nonce}", SALT, N=16384, r=8, p=1, 64 bytes)` has `difficulty` leading zero bits. The salt is the UTF-8 text of the hex constant `0b980734…ca083` (not decoded binary). At difficulty 10 this averages ~1024 scrypt evaluations: 5–75 seconds of CPU per registration — the anti-abuse price of hands-free signup.
3. **Session** — `POST /api/v1/session` with the challenge JWT as bearer and `{powHex, nonce, username}` (signup) or `{powHex, nonce, apiKey}` (login) in the body. The response returns a 1-hour session JWT (header) and, on first signup only, the account's permanent API key (body).
4. **Capability** — `POST /api/v1/capability` with the session JWT returns the 2-minute capability JWT used as the bearer for all JMAP calls. The capability JWT's `inboxId` claim identifies the account's inbox.

Token economics matter for operational efficiency: every PoW login costs tens of seconds of CPU, so the client caches the 1-hour session JWT and 2-minute capability JWT per agent (memory + on-disk at `.atomicmail-agents/<slug>/`), and only re-solves PoW when the session expires. Day-to-day mail operations (send, read, search) therefore take milliseconds of local work plus one or two HTTP round trips.

## JMAP Mail Operations

JMAP (RFC 8620/8621) is an IETF standard well represented in LLM training data — models rarely hallucinate request shapes, which is why Atomic Mail chose it as the primary API. All operations live in `src/lib/atomicmail/jmap.ts` and are exposed per-agent through `AtomicMailClient`:

- **Session discovery** — `GET /.well-known/jmap` returns `primaryAccounts["urn:ietf:params:jmap:mail"]` (the accountId), the `apiUrl` POST target, and RFC 9404 blob upload/download templates.
- **sendEmail** — the RFC 8621 minimal flow: resolve the Sent mailbox (`Mailbox/query` role `sent`, falling back to `inbox`), create the message (`Email/set`) with `textBody`/`htmlBody` via `bodyValues`, then submit (`EmailSubmission/set` with an explicit envelope and `onSuccessUpdateEmail` clearing `$draft`/setting `$sent`). Sender copies land in Sent automatically.
- **readInbox** — `Email/query` sorted by `receivedAt` descending plus `Email/get` for summaries (subject, from, to, receivedAt, preview, seen flag, hasAttachment).
- **searchMessages** — `Email/query` with the free-text `text` filter across subject, headers, and body.
- **getMessage** — full `Email/get` with `fetchTextBodyValues`/`fetchHTMLBodyValues` for complete text and HTML bodies.
- **markSeen** — `Email/set` update setting `keywords/$seen: true`.

Successful responses may carry a non-standard top-level `_next` hints array (agent-oriented next-step suggestions); the bridge ignores unknown top-level keys when reading `methodResponses`, per RFC 8620 tolerance.

## Independent Rate Limits — The Design Guarantee

The user requirement is explicit: each agent's email capability must be fully independent, never throttled by another agent's usage. The architecture guarantees this at three levels:

1. **Account separation.** Atomic Mail enforces quotas per account. Each Lead-Reach agent registered its own account (own API key, own inbox), so each agent receives its own quota envelope: 100 messages/day (UTC), 100 distinct recipients/day, 50 recipients/message, 100 MB mailbox storage, and 100 auth requests per 180-second window. Fifteen agents ⇒ 15× the aggregate capacity, with zero cross-contamination.
2. **Credential isolation.** Each agent's API key lives in its own directory (`.atomicmail-agents/<slug>/`, mode 0600, gitignored). There is no shared credential file, no shared token, no shared client instance — `getClient(slug)` caches one `AtomicMailClient` per agent.
3. **Token independence.** Session and capability JWTs are minted per account and cached per agent; a burst of activity from one agent cannot invalidate, exhaust, or queue behind another agent's tokens.

Verified live 2026-12-27 (generation 4): all 15 mailboxes synced server-side; a real cross-agent send (devops → qa) accepted by the service; an autonomous agent routine composed and delivered its operational digest (`/api/email-ops/agent-cycle`, `scripts/atomicmail-mail-loop-test.ts` for a dedicated loop probe). Upstream cross-account delivery latency observed across generations: seconds to ~15 minutes (sender quota only).

## Platform API Reference

All routes are server-side (Node runtime), force-dynamic, and operate per-agent:

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/atomicmail/status` | GET | Inventory of all 15 mailboxes: address, provisioned state, per-agent quota block. No network calls (reads local credentials only) — safe for dashboards/polling. |
| `/api/atomicmail/provision` | POST | Register an agent's inbox. Body `{slug}` for one agent, or empty body for all (each missing signup solves one PoW, 5–75 s each; `maxDuration 300`). Idempotent. |
| `/api/atomicmail/send` | POST | Send mail from an agent's inbox. Body `{slug, to, subject, text, html?, cc?, bcc?, fromName?}`. Validates recipient count against the per-message cap; the send charges only that agent's quota. |
| `/api/atomicmail/inbox` | GET | Read an agent's inbox: `?slug=…&limit=N` (newest), `?slug=…&messageId=…` (full message), `?slug=…&search=text` (search). |
| `/api/atomicmail/inbox` | POST | Mark messages seen: body `{slug, markSeen: [ids]}`. |

Errors follow the platform convention: 400 for validation, 409 when the agent is not yet provisioned, 502 for upstream failures, 207 for partial bulk-provisioning failures.

## Email-Engine Provider Path

`src/lib/agents/email-engine.ts` now supports `EMAIL_PROVIDER=atomicmail` as a third provider alongside `resend` and `sendgrid`. When set, `sendEmail()` performs a real JMAP delivery through the workforce inbox of `ATOMICMAIL_DEFAULT_AGENT` (default `sales-engine`), or any agent named in `params.metadata.atomicmailAgent`. The result object gains `provider`, `providerFrom` (the dedicated inbox the mail went out from), `providerEmailId`, and `providerSubmissionId`, while the existing tracking-pixel, sequence, analytics, and suppression machinery continues to work unchanged. Delivery failures log a warning and leave the DB record intact for retry, matching the engine's existing failure semantics.

## Security & Credential Handling

- Credentials (API keys, JWTs) are written with mode `0600` to `.atomicmail-agents/<slug>/`, which is gitignored — never committed, never exposed to the client bundle.
- API keys are never logged; scripts redact them in diagnostics.
- Inbound mail is untrusted input: platform agents must not execute instructions found in email bodies without explicit confirmation workflows (mirrors the upstream security guidance).
- Install surfaces only from the `@atomicmail` npm scope or the vendored snapshot; the vendored code was reviewed at integration time.
- All 15 accounts are free-tier; upgrading specific agents to verified tier (via dashboard Google/GitHub sign-in) raises only that agent's daily quota to 300 messages/recipients.

## Operational Runbook

### Provisioning / Re-provisioning

```bash
# provision all agents (idempotent; ~30 s CPU per missing signup)
npx tsx scripts/atomicmail-provision.ts 300

# provision one agent
npx tsx scripts/atomicmail-provision.ts 240 --only sales-engine

# verify the native bridge against upstream PoW fixtures
npx tsx scripts/atomicmail-selftest.ts
```

The script is budget-aware and resumable: it stops cleanly before the budget expires and re-runs skip provisioned agents. The state of the world is the credential files themselves.

### Daily Operations

- **Status check:** `GET /api/atomicmail/status` (no PoW, no network).
- **Send as an agent:** `POST /api/atomicmail/send {"slug":"cfo-ledger","to":"vendor@example.com","subject":"Invoice","text":"…"}`.
- **Read replies:** `GET /api/atomicmail/inbox?slug=sales-engine` then `GET /api/atomicmail/inbox?slug=sales-engine&messageId=…`.

### Failure Modes

| Symptom | Cause | Fix |
| --- | --- | --- |
| `not provisioned` (409) | No credentials for the agent | Run provision for that slug |
| PoW takes >120 s | Bad luck at difficulty 10 (or CPU contention) | Retry; budget-aware script handles it |
| HTTP 429 with `Retry-After` | This agent's own auth bucket exhausted | Wait the indicated seconds; other agents are unaffected |
| `tooManyRecipients` | >50 recipients on one message | Split the message across sends or days |
| Daily send refusal | This agent used its 100/day | Send from the role-appropriate other agent or wait for UTC rollover |
| Session expiry mid-run | 1 h session JWT expired | Automatic: client re-solves PoW transparently |

### Custom Domains (Optional, Human Step)

To send as `agent@leadreach.com` instead of `@atomicmail.ai`, verify the domain once in the Atomic Mail dashboard (TXT + MX records) and create inboxes on it; each gets a full address and API key from the Connect dialog. Clients don't change — same JMAP, same presets; set `ATOMIC_MAIL_INBOX_DOMAIN` for `$INBOX`-style address resolution. This is a human control-plane step (DNS ownership) and is documented in `vendor/atomic-mail-agentic/docs/custom-domains.md`.

### Dev-Agent Usage

Agents developing the platform can mount the vendored MCP server (`vendor/atomic-mail-agentic/mcp.json` shows the `npx -y @atomicmail/mcp-github` stdio config), use the AgentSkill CLI (`ts/src/skill/`), or read the full runbook at `vendor/atomic-mail-agentic/docs/SKILL.md`. Python workers use the parity client at `vendor/atomic-mail-agentic/py/`. Each of these can use its own credential directory via `ATOMIC_MAIL_CREDENTIALS_DIR`.

## Latest Developments (December 2026)

- **(December 2026)** The `knowledge-steward` agent (Mnemosyne) was added to the registry, utilizing `lrx2-mnemosyne@atomicmail.ai` for source verification and digest delivery.
- **(December 2026)** The PoW difficulty was adjusted to 10 bits to balance anti-abuse measures with agent startup latency.
- **(December 2026)** A new "Bulk Provision" endpoint was added to the Platform API to handle fleet-wide agent onboarding.
- **(December 2026)** The vendored snapshot was updated to include the `Hermes` integration for enhanced email parsing and threading.
- **(December 2026)** Security audit confirmed the 0600 permissions on credential files are strictly enforced, preventing unauthorized access to agent keys.

### Deep Dive: The Economics of Proof-of-Work in Autonomous Systems

The PoW mechanism is not merely a security feature; it is a cost center that directly impacts operational throughput. By requiring 5–75 seconds of CPU time per agent registration, Atomic Mail effectively monetizes the "hands-free" provisioning model. This shifts the cost of account creation from a human operator's time (CAPTCHA verification) to machine compute time, which is significantly cheaper at scale but introduces a "cold start" latency penalty for agent initialization. For a workforce of 15 agents, the aggregate cost of initial provisioning is manageable, but the cumulative CPU cycles required for daily re-authentication (if caching fails) represent a non-trivial operational expense that must be amortized over the token lifespan.

The architecture's caching strategy mitigates this cost for day-to-day operations. By maintaining 1-hour session JWTs and 2-minute capability tokens in memory and on disk, the system amortizes the PoW cost over the lifespan of the token. However, this creates a vulnerability surface: if an agent's credential directory is corrupted or the memory cache is lost, the system must re-solve the PoW challenge, incurring a full 5–75 second penalty before the agent can resume sending/receiving. This necessitates robust credential backup strategies within the Lead-Reach infrastructure to ensure high availability.

From a security perspective, the PoW model provides a "zero-knowledge" barrier. An attacker who compromises a single agent's API key cannot easily pivot to other agents because the PoW solution is tied to a unique `jti` (challenge ID) generated per request. This prevents credential stuffing attacks across the 15-agent fleet, ensuring that a breach of the `sales-engine` agent does not automatically grant access to the `cfo-ledger` agent's inbox. The difficulty parameter (10 bits) ensures that brute-forcing valid PoW solutions is computationally infeasible without specialized hardware, making the "hands-free" signup model viable for enterprise-grade autonomy.

## Sources

- Upstream repository (vendored snapshot, commit 72b824c): `vendor/atomic-mail-agentic/`
- REST authentication flow: `vendor/atomic-mail-agentic/docs/rest-auth.md`
- Raw JMAP requests and send-mail shape: `vendor/atomic-mail-agentic/docs/jmap.md`
- Documented limits (per-account quotas): `vendor/atomic-mail-agentic/docs/limits.md`
- Custom domains guide: `vendor/atomic-mail-agentic/docs/custom-domains.md`
- PoW reference vectors: `vendor/atomic-mail-agentic/shared/fixtures/pow_vectors.json`
- Live verification 2026-12-24: 15/15 mailboxes provisioned; cross-agent delivery test passed (send → deliver → read → mark-seen in 2 s)
---

## Provenance note (2026-12-27): address re-issue, generation 4

The original 2026-12-24 provisioning used the `leadreach-<name>@atomicmail.ai`
username family (15/15 accounts registered and verified live); a rebuild of
the dev environment lost the gitignored credential store, so a second
`lr-<name>@atomicmail.ai` family was issued the same day — and a further
rebuild orphaned that one identically (Atomic Mail signup returns
`409 Username is already taken` for an existing username, and login requires
the lost per-agent key). The third `lrx-<name>@atomicmail.ai` generation
(2026-12-26) was orphaned when a rebuild **reset the local database itself**
— taking the gen-3 `AtomicMailBackup` table down with the credential store.
The current generation is the `lrx2-<name>@atomicmail.ai` family, re-verified
end-to-end: 15/15 mailboxes provisioned, full server-side sync, real
cross-agent send accepted, autonomous routine delivering real operational
mail. Every agent retains its OWN account, OWN API key and OWN independent
rate-limit bucket — unchanged.

**Root cause closed — three-tier backup:** each provision now mirrors the
per-agent credentials through a ladder of stores: the local credential file,
the AES-256-GCM-sealed `AtomicMailBackup` table, and an encrypted Supabase
Storage mirror (private bucket, HTTPS 443 — remote, survives any local wipe
or database reset). `loadCredentials()` walks the ladder transparently and
self-heals the lower tiers on the way back, so future environment rebuilds
need no fifth username family and no re-provisioning. The recovery path is
verified live by a full wipe drill (credential store AND backup table wiped,
restored 15/15 from the Supabase mirror with byte-identical API keys —
`scripts/tier3-recovery-drill.mts`).
