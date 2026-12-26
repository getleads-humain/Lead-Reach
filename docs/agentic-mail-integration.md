# AgenticMail Integration — Agent Comms (SMS · Voice · Self-Hosted Mail)

> **Status:** live since 2026-12-27 · Upstream: [agenticmail/agenticmail](https://github.com/agenticmail/agenticmail) (MIT) · Vendored snapshot: `vendor/agenticmail/` (commit `8f9a2ee1`, provenance in `vendor/agenticmail/PROVENANCE.md`)

## What it adds

AgenticMail is the platform's **email, SMS & phone-call infrastructure for AI agents**: send and receive real email and text messages, and place agent-driven outbound voice calls — all programmatically. LeadReach vendors the full upstream project and self-hosts it, giving the 15-agent workforce:

1. **Real SMS** — per-agent numbers, two-way (inbound syncs into an auditable feed)
2. **Agent-driven outbound voice calls** — "call missions" with a task brief, optional realtime voice runtime, mid-call operator queries, and transcripts
3. **A second, self-hosted mail channel** — one account per agent on our own domain (Stalwart), beside the @atomicmail.ai inboxes
4. **A 200+ playbook call-skill library** — BANT discovery, gatekeeper handling, objection de-escalation, negotiation anchors… (loaded from the vendored snapshot at runtime)

## Architecture

```
┌──────────────────────────── LeadReach (Next.js) ────────────────────────────┐
│ /comms-ops console      /api/agenticmail/* routes      workforce runtime    │
│      │                        │                            │                │
│      └──────────── src/lib/agenticmail/ (typed bridge) ─────┘                │
│              actions · client · agents · credentials · skills · tools       │
│      │                        │                            │                │
│   Prisma: AgentCommsCredential (sealed ak_ keys) · AgentSmsMessage ·         │
│           AgentCallMission · EmailOpsLog (audit)                            │
└──────────────────────────────────┬───────────────────────────────────────────┘
                                   │ HTTPS, Bearer (mk_ master / ak_ per-agent)
                    ┌──────────────▼──────────────┐
                    │ AgenticMail server (self-   │
                    │ hosted: docker-compose) —   │
                    │ /api/agenticmail/{health,   │
                    │ accounts, mail, sms, calls} │
                    │ + Stalwart mail + 46elks /  │
                    │ Twilio SMS & voice          │
                    └─────────────────────────────┘
```

**Independent rate limits by design** (mirrors the Atomic Mail mailbox design): each workforce agent is a *separate* AgenticMail account (`lrxam-<name>`, 15 accounts) with its own `ak_` key — no shared bucket, no cross-agent throttling.

## Setup

### 1. Stand up the server

```bash
cd vendor/agenticmail
docker compose up -d          # API server + Stalwart mail server
# or the one-line installer on a dedicated host:
# curl -fsSL https://raw.githubusercontent.com/agenticmail/agenticmail/main/install.sh | bash
```

Configure SMS + phone transports per the upstream docs (`docs/` in the snapshot; `POST /sms/setup` for 46elks/Google Voice, `POST /phone/transport/setup` for 46elks/Twilio). Health check: `GET <server>/api/agenticmail/health` (no auth).

### 2. Configure the platform

```bash
AGENTICMAIL_API_URL=https://comms.yourdomain.tld   # server root, no /api/agenticmail
AGENTICMAIL_API_KEY=mk_...                          # master key
# optional: AGENTICMAIL_BACKUP_KEY=openssl rand -hex 32
```

### 3. Provision the 15 agent accounts

Open **/comms-ops** (founder login — same as Email Ops) → *Agent accounts* → **Provision missing**. Each click mints the account via the master key and seals its `ak_` key (AES-256-GCM) into the `AgentCommsCredential` table. Nothing is ever stored in plaintext.

## Surfaces

| Surface | Where | What |
| --- | --- | --- |
| Comms Ops console | `/comms-ops` (landing hero + Email Ops header) | status, provisioning, SMS composer + feed, voice dialer + mission feed + transcripts, call-skill browser |
| Founder API | `/api/agenticmail/*` | `status`, `provision`, `email/send`, `inbox`, `sms/send`, `sms/messages`, `voice/call`, `voice/calls`, `voice/mission`, `skills` — all session-guarded |
| Workforce tools | registered at boot (`src/instrumentation-node.ts`) | `agenticmail_send_sms`, `agenticmail_start_voice_call`, `agenticmail_call_skills`, `agenticmail_check_inbox`, `agenticmail_call_status` |
| Call-skill library | `vendor/agenticmail/packages/core/src/skills/built-in/` | 200+ JSON playbooks; recommended B2B subset flagged in console + tools |
| Ops loop | boot + every 10 min | refreshes non-terminal call-mission statuses (terminal states stop polling) |

## Data model

- `AgentCommsCredential` — per-agent sealed `ak_` keys (slug, account name, AES-256-GCM ciphertext)
- `AgentSmsMessage` — the SMS feed (direction, E.164 to/from, body, status, external id for dedupe)
- `AgentCallMission` — mission tracking (upstream mission id, task, status, skill, transcript JSON)
- `EmailOpsLog` — the audit ledger gains actions `sms-send`, `voice-call`, `agenticmail-send`, `provision`

## Security & compliance

- **Key hygiene** — master key never leaves env; agent keys are sealed at rest and returned by upstream exactly once; sealed credentials are restorable across environment rebuilds.
- **Audit** — every send/dial/provision is ledgered with agent, summary, and status.
- **Consent-first** — SMS and calls only to prospects who opted into the channel; regional rules (TCPA, GDPR/ePrivacy) per `knowledge/regions/`; the call-skill library's disclaimer (no mass cold-calling without per-prospect authorization) is enforced policy. See `knowledge/playbooks/agentic-mail-comms.md`.
- **Graceful degradation** — unset env ⇒ every surface returns a clean "not configured"; no crashes, no hangs, CI unaffected (`vendor/**` excluded from tsc + eslint, so the 632-file snapshot never moves the ratchet baselines).

## Troubleshooting

| Symptom | Response |
| --- | --- |
| "not configured" | `AGENTICMAIL_API_URL` / `_API_KEY` unset; start the server (step 1) |
| "unreachable" | `GET <server>/api/agenticmail/health`; check container + Stalwart |
| Provision fails "already exists" | Stale server-side account without a local key — delete it upstream (`DELETE /accounts/:id` with master) or inject via `AGENTICMAIL_AGENT_KEYS_JSON` |
| SMS "no provider yet" | Run `POST /sms/setup` for that agent's number upstream |
| Missions stuck "dialing" | Check `GET /phone/capabilities`; the 10-min loop or console Refresh picks up state changes |

## For platform-dev agents

The full operations reference lives in the Technology-department KB (`src/lib/workforce/kb/technology.ts` → "AgenticMail Comms Layer — Operations Reference") and the serving-agent playbook at `knowledge/playbooks/agentic-mail-comms.md`. Upstream source is vendored for study/extension — keep `vendor/` byte-faithful and put LeadReach-specific behavior in `src/lib/agenticmail/`.
