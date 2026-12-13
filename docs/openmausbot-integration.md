# OpenMausBot Superpowers — Integration Guide

Lead-Reach vendors [OpenMausBot](https://github.com/milind-soni/OpenMausBot) —
the open-source Grok Bot alternative ("your own team of AI bots, in a chat
app") — and bridges its superpowers into the platform, the AI agents that
serve users, and the AI agents that develop the platform.

- **Snapshot:** `vendor/openmausbot/` (curated; upstream commit `c02f615`, Apache-2.0)
- **Provenance and scope:** `vendor/openmausbot/PROVENANCE.md`
- **Bridges (compiled, tested):** `src/lib/openmaus/`
- **API surface:** `src/app/api/openmaus/*`
- **Tests:** `npx tsx scripts/test-openmaus-bridges.ts` (48 checks)

## What the superpowers are, and where they live

| Superpower | What it does for Lead-Reach | Where |
| --- | --- | --- |
| **Portable skills (SKILL.md)** | One text format for agent skills, importable from any OpenMausBot/Claude-Code-style skill folder. Validates names, caps sizes, and statically scans for the three registry red flags (base64 blobs, `curl\|sh`, invisible Unicode). | `src/lib/openmaus/skill-md.ts` |
| **Skill-fit ranking** | Deterministic word-share ranking of skills against a task description — no model call, ~1ms, stable between turns. | `src/lib/openmaus/skill-fit.ts` |
| **12 built-in skills** | data-dashboards, social-posts, video-studio, wrap-api, publish-to-netlify, script-burgers, animated-avatar, connected-app-pages, create-verification-skill, openmausbot-docs, phone-connection, phone-harness — embedded and installed into the AgentSkill registry for the workforce agents they fit. | `src/lib/openmaus/vendored-skills.ts` (generated) |
| **Team playbooks (openmaus.package / BotMRR Markdown)** | Install a complete team from one Markdown file: agents → `WorkforceAgent`, skills → `AgentSkill`, routines → `AgentCronJob` (always paused, like upstream), connections stay off until approved. Accepts pasted text or a public URL (SSRF-guarded). | `src/lib/openmaus/package-format.ts`, `src/lib/openmaus/team-install.ts` |
| **Decision model** | Ask AI routing: deterministic word-share ranking first (no model call), one small LLM call only when ambiguous, lead-agent fallback when the model is off or unsure. | `src/lib/openmaus/decision-routing.ts` |
| **GLM endpoint map + provider ranking** | Canonical Z.ai / BigModel endpoints and tiered provider ordering for fallback chains. | `src/lib/openmaus/glm-endpoints.ts` |
| **Upstream design docs** | 280+ docs — decision-model, approval-levels, routine-schedules, memory, team-sharing, org-library, bot-api, composio, custom-mcp-servers — the playbook patterns the platform agents read and apply. | `vendor/openmausbot/docs/` |

## API surface

| Route | Method | Body | Effect |
| --- | --- | --- | --- |
| `/api/openmaus/catalog` | GET | — | Capabilities manifest, skill catalog (with scan warnings + fitted agents), installed package agents. |
| `/api/openmaus/skills/sync` | POST | — | Sync the 12 vendored skills into `AgentSkill` (idempotent). |
| `/api/openmaus/skills/import` | POST | `{ markdown, agent? }` | Import one SKILL.md (validated + scanned) for the agents it fits, or a requested agent. |
| `/api/openmaus/teams/import` | POST | `{ markdown \| url, dryRun? }` | Review (`dryRun`) or install a team playbook. Agents → `WorkforceAgent` (`openmaus-<pkg>-<key>`), skills → `AgentSkill`, routines → `AgentCronJob` paused. |
| `/api/openmaus/routing` | POST | `{ message, useLlm? }` | The Ask AI decision model: returns agent + method (deterministic / llm / lead-fallback) + scores + reason. |

## How Ask AI uses it

`src/app/api/ai-assistant/smart-chat/route.ts` now classifies intent in
three layers:

1. **OpenMausBot decision model (deterministic)** — word-share ranking over
   the action surface; when the best action clears a margin over the
   runner-up, the LLM call is skipped entirely (the upstream "few hundred
   milliseconds → ~1ms" decision-model win). The same words always pick the
   same action, so behavior is stable between turns.
2. **LLM classification** — only when the ranking is ambiguous.
3. **Keyword fallback** — unchanged, always works.

## Maintenance

- After changing skills under `vendor/openmausbot/skills/`, regenerate the
  embedded catalog: `npx tsx scripts/gen-openmaus-catalog.ts`
- Run the bridge tests: `npx tsx scripts/test-openmaus-bridges.ts`
- To extend the vendored snapshot (more upstream paths), follow
  `vendor/openmausbot/PROVENANCE.md` and update the manifest there.
- License compliance: upstream LICENSE + NOTICE are vendored unmodified;
  Lead-Reach-specific code lives only in `src/lib/openmaus/` and carries
  attribution headers. Do not modify files under `vendor/`.

## For platform development agents

- The vendored `shared/` library is a reference implementation of proven
  patterns (zod gates, package validation, SSRF-safe connection slots,
  canonical JSON). Before building a similar mechanism from scratch, check
  whether `vendor/openmausbot/shared/` already solved it — read the module,
  port the pure parts into `src/lib/openmaus/` with an attribution header,
  and add a test to `scripts/test-openmaus-bridges.ts`.
- Upstream docs worth reading before extending: `docs/decision-model.md`
  (routing), `docs/approval-levels.md` (permission broker),
  `docs/routine-schedules.md` (scheduling), `docs/team-sharing.md` (package
  export/import), `docs/bot-api.md` (agent API surface).
