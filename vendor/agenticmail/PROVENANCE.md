# Vendored Snapshot — AgenticMail

This directory is a **curated, license-compliant snapshot** of the upstream
repository [agenticmail/agenticmail](https://github.com/agenticmail/agenticmail),
vendored into Lead-Reach so that the platform, its AI agents, and the agents
that develop the platform can use its capabilities directly from this codebase.

## Upstream snapshot

| Field | Value |
| --- | --- |
| Repository | https://github.com/agenticmail/agenticmail.git |
| Commit | `8f9a2ee1909a372b131ba1fcc73f24500f37978a` |
| Commit date | 2026-11-26 13:21:56 -0500 |
| Upstream tagline | Email, SMS & phone-call infrastructure for AI agents — send and receive real email and text messages, and place agent-driven outbound voice calls, all programmatically |
| License | MIT (`LICENSE`, see also `NOTICE`, `PRIVACY.md`, `SECURITY.md`) |
| Vendored on | 2026-12-27 |

## What is included

| Path | Upstream path | Why |
| --- | --- | --- |
| `packages/core/` | `packages/core/` | The full capability core: mail sender/receiver/parser/sanitizer + spam filter + outbound guard, `SmsManager`, `PhoneManager` (46elks + Twilio transports, realtime voice bridge), gateway (DNS, tunnel, relay, Cloudflare, domain purchase), Stalwart admin, storage + BM25F search, agent memory, threading, accounts. **Including the built-in call-skill library (`packages/core/src/skills/built-in/`, 200+ JSON phone-call playbooks) that `src/lib/agenticmail/skills.ts` loads at runtime.** |
| `packages/api/` | `packages/api/` | The REST API server (`/api/agenticmail/*`) this platform's client (`src/lib/agenticmail/client.ts`) speaks to: mail, SMS, phone/calls, accounts, tasks (inter-agent RPC), domains, memory, events/SSE. `REFERENCE.md` documents every route. |
| `packages/mcp/` | `packages/mcp/` | The MCP server exposing the same surface as tools (`send_email`, `check_inbox`, `send_sms`, call tools, memory tools) — reference for Lead-Reach's own tool naming and a ready-made MCP endpoint for the platform's MCP client layer. |
| `packages/claudecode/`, `packages/codex/`, `packages/openclaw/` | same | Host-bridge plugins (dispatcher, wake patterns, inbox injection) — the playbook for how an agent harness integrates mail-driven wake-ups; studied by platform-dev agents extending the workforce runtime. |
| `agenticmail/` (facade) | `agenticmail/` | The `@agenticmail/cli` package source (bootstrap, shell, chat UI, telegram bridge) — the operator-side tooling used to stand the server up. |
| `docker/`, `docker-compose.yml` | same | Self-hosting setup: Stalwart mail server config + the full stack composition used to deploy Lead-Reach's own instance. |
| `docs/` | `docs/` | Design + operations docs (wake patterns, skill-library plan, realtime voice plan). |
| `examples/` | `examples/` | Canonical usage examples (send-email, check-inbox, sms-verification, multi-agent). |
| `plugin/`, `plugin-codex/` | same | Agent-facing install/coordinate skills. |
| `research/` | `research/` | The *Structured RPC vs. Text-Based Sub-Agent Orchestration* paper + benchmark results — the evidence behind the `call_agent` inter-agent RPC pattern. |
| Root files | root | `README.md`, `AGENTS.md`, `CLAUDE.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `PRIVACY.md`, `NOTICE`, `SUBMISSION.md`, `install.sh`, `tsconfig.base.json`, `glama.json`. |

Excluded from the snapshot: `.git/` (upstream history) and `.github/` (upstream CI).

**Local deviation from byte-fidelity (the ONLY class of one, 2026-12-27):**
28 inert secret-shaped *test fixtures* were replaced with
`[REDACTED-test-fixture]` placeholders: 24 in
`packages/core/src/__tests__/outbound-guard.test.ts` (fake Stripe secret/
restricted/publishable keys, OpenAI / Anthropic keys, AWS access-key IDs,
GitHub tokens, JWTs, Slack + Discord webhook URLs, PEM private-key headers —
upstream uses them as inputs for the outbound guard's leak detection), 3
Telegram bot-token fixtures across `packages/core/src/__tests__/telegram.test.ts`
and `packages/api/src/__tests__/telegram-routes.test.ts`, and one PEM-header
example in `README.md`.
GitHub push protection pattern-matches even fake, low-entropy secrets and
blocks the push otherwise (the same treatment the vendored OpenMausBot files
received). Everything else is byte-faithful to upstream commit `8f9a2ee1`.

## How Lead-Reach uses it

- **Platform integration** — `src/lib/agenticmail/` is the typed bridge: config,
  REST client, per-agent credential sealing, call-skill loader, and the
  server-side actions the API routes and workforce tools call.
- **Runtime** — self-hosted via `docker-compose.yml` (Stalwart + API server);
  the platform talks to it with `AGENTICMAIL_API_URL` + `AGENTICMAIL_API_KEY`
  (master `mk_` key) and per-agent `ak_` keys minted through
  `POST /accounts` (see `src/lib/agenticmail/credentials.ts`).
- **Serving agents** — the workforce's 15 agents each get their own AgenticMail
  account (independent rate limits, mirroring the Atomic Mail per-agent design)
  and gain SMS + agent-driven outbound voice calls through the
  `agenticmail_*` tools registered at boot.
- **Platform-dev agents** — `knowledge/playbooks/agentic-mail-comms.md` and the
  Technology-department KB in `src/lib/workforce/kb/technology.ts` document the
  integration; this snapshot is the reference source for extending it.

See `docs/agentic-mail-integration.md` for the full runbook.

## Maintenance

This is a **snapshot**, not a submodule — it does not track upstream
automatically. To refresh: re-vendor from a newer upstream commit, update the
commit table above, and re-run the CI ratchets. Keep the vendored tree
byte-faithful to upstream (no local edits inside `vendor/`) so future
refreshes stay conflict-free; Lead-Reach-specific behavior lives in
`src/lib/agenticmail/`.
