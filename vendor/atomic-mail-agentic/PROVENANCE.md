# Vendored Snapshot — Atomic Mail Agentic

This directory is a **curated, license-compliant snapshot** of the upstream
repository [Atomic-Mail/atomic-mail-agentic](https://github.com/Atomic-Mail/atomic-mail-agentic.git),
vendored into Lead-Reach so that the platform, its AI agents, and the agents
that develop the platform can use its capabilities directly from this codebase.

Atomic Mail gives **every AI agent a real, dedicated inbox** (`@atomicmail.ai`),
registered hands-free through a proof-of-work signup (no human setup), managed
end-to-end over **JMAP (RFC 8620/8621)**, and rate-limited **per account** — so
each agent's sending capacity is fully independent of every other agent's.

## Upstream snapshot

| Field | Value |
| --- | --- |
| Repository | https://github.com/Atomic-Mail/atomic-mail-agentic.git |
| Commit | `72b824c7918a41fef403b6aa5f799c25e5056951` |
| Commit date | 2026-12-08 12:08:36 +0300 |
| License | MIT (`LICENSE`) |
| Upstream description | Give your agent a real inbox — email provider for autonomous AI agents (PoW signup, JMAP, MCP + AgentSkill clients) |
| Website / Docs | https://atomicmail.ai · https://docs.atomicmail.ai |

## What is included

| Path | Upstream path | Why |
| --- | --- | --- |
| `ts/` | `ts/` | The full TypeScript client stack: `src/lib/agent/` (PoW solver, auth chain, JMAP runner, presets, credential store, calendar), plus MCP server, AgentSkill CLI, LangChain toolkit, Vercel AI SDK tools, and the Deno test suite (reference vectors for the native bridge in `src/lib/atomicmail/`). |
| `py/` | `py/` | Python client parity layer — usable by Lead-Reach `python-workers/` and `python-genleads/`. |
| `integrations/` | `integrations/` | Published integration surfaces: the unified in-repo skill tap (`integrations/skill/`, ClawHub `atomicmail` skill v0.3.37), Dify plugin, n8n node bundle, Hermes and Claude plugin manifests. |
| `docs/` | `docs/` | The complete agent-facing documentation set (getting-started, rest-auth, jmap, limits, custom-domains, calendar, webhooks, examples, SKILL.md runbook, …) — the playbook Lead-Reach platform agents read and apply. |
| `test/` | `test/` | Manual release QA checklists. |
| `.claude-plugin/`, `.cursor-plugin/`, `server.json`, `mcp.json`, `glama.json` | same | Host/plugin manifests so any MCP-capable dev agent can mount the vendored server unchanged. |
| Root files | root | `README.md`, `AGENTS.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE`, `package.json` (upstream docs-site manifest, inert here). |
| `assets/Logo.png` | `assets/` | Logo for platform UI surfaces. |

## What is excluded (and how to add it)

- `.git/` — upstream history; re-vendor with `git clone` + `rsync` (see below).
- `.github/` — upstream CI workflows, not used by Lead-Reach CI.
- `assets/atomic-mail-agentic-demo.gif` (8 MB binary) — demo animation; fetch
  from upstream if needed.
- `package-lock.json`, `.npmrc` — upstream docs-site lockfile and registry
  config; irrelevant to the Lead-Reach install.

## How Lead-Reach uses this snapshot

1. **Native bridge** — `src/lib/atomicmail/` implements the same
   PoW → session → capability → JMAP chain natively in the platform's own
   TypeScript (no Deno dependency), one client per agent.
2. **Agent mailboxes** — each of the 15 workforce agents gets a **dedicated
   Atomic Mail account** (`leadreach-<name>@atomicmail.ai`) provisioned by
   `scripts/atomicmail-provision.ts`; credentials live in
   `.atomicmail-agents/<slug>/` (gitignored). One account per agent ⇒ one
   independent rate-limit bucket per agent (auth: 100 req / 180 s each;
   sending: 100 messages / 100 recipients per day each; storage 100 MB each).
3. **Platform API** — `src/app/api/atomicmail/*` exposes status, provisioning,
   send, and inbox reads to the platform and its users.
4. **Dev agents** — the MCP config in `mcp.json`, the CLI in `ts/src/skill/`,
   and the runbook in `docs/SKILL.md` are directly usable by the agents that
   develop and operate Lead-Reach.
5. **Python surfaces** — `py/` mirrors the client for the Python worker fleet.

## Re-vendoring (refresh procedure)

```bash
git clone --depth 50 https://github.com/Atomic-Mail/atomic-mail-agentic.git /tmp/atomic-mail-agentic
cd /tmp/atomic-mail-agentic && git rev-parse HEAD   # record in PROVENANCE.md
rsync -a --exclude='.git' --exclude='.github' --exclude='.npmrc' \
  --exclude='package-lock.json' --exclude='assets/atomic-mail-agentic-demo.gif' \
  ./ /home/z/my-project/vendor/atomic-mail-agentic/
```

Then update the commit table above and re-verify `src/lib/atomicmail/` against
`ts/src/lib/agent/` (PoW vectors: `ts/src/lib/agent/auth/agent-pow.vectors.test.ts`).
