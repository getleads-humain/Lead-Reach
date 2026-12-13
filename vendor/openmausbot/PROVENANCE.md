# Vendored Snapshot — OpenMausBot

This directory is a **curated, license-compliant snapshot** of the upstream
repository [milind-soni/OpenMausBot](https://github.com/milind-soni/OpenMausBot),
vendored into Lead-Reach so that the platform, its AI agents, and the agents
that develop the platform can use its capabilities directly from this codebase.

## Upstream snapshot

| Field | Value |
| --- | --- |
| Repository | https://github.com/milind-soni/OpenMausBot.git |
| Commit | `c02f615769dfce9468d0ef84b2b26bee1ecacd49` |
| Commit date | 2026-12-13 12:21:25 +0000 |
| License | Apache License 2.0 (`LICENSE`, see also `LICENSING.md`, `NOTICE`) |
| Upstream description | The open-source Grok Bot alternative: your own team of AI bots in a chat app |

## What is included

| Path | Upstream path | Why |
| --- | --- | --- |
| `skills/` | `skills/` | The 12 built-in portable agent skills (`SKILL.md` format — data dashboards, social posts, video studio, wrap-api, publish-to-netlify, …) importable by Lead-Reach workforce agents via `src/lib/openmaus/`. |
| `shared/` | `shared/` | The full portable capability library (~350 pure TypeScript modules): SKILL.md parsing and validation, skill-fit ranking, the portable team/package format (`openmaus.package` + BotMRR Markdown), AI provider ranking, GLM endpoint map, routine schedules, connector scopes, memory model, approval/live-approval, tool budgets, and their test vectors. |
| `docs/*.md` | `docs/` (text only) | 280+ design and operations documents (decision-model, team-sharing, org-library, bot-api, approval-levels, composio, custom-mcp-servers, routine-schedules, memory, superpowers specs, …) — the playbook that Lead-Reach platform agents read and apply. |
| Root files | root | `README.md`, `DESIGN.md`, `AGENTS.md`, `NOTICE`, `LICENSING.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `.env.example`. |

## What is excluded (and how to add it)

Excluded because they are the upstream Electron/desktop application surface
(Lead-Reach is a Next.js platform with its own server and UI), or heavy binary
assets:

- `server/` (68 MB) — the upstream local harness server
- `src/` (61 MB) — the upstream Electron renderer
- `electron/`, `companion/`, `relay/`, `connector/`, `cloudflare/`, `native/`, `deploy/`, `build/`, `apps/`, `packages/`, `evals/`, `third_party/`, `scripts/`, `public/`, `.github/`, `.claude/`
- `docs/verification/` (76 MB), `docs/pr-screenshots/`, all image/binary assets

To extend the snapshot, clone the upstream at the commit above and copy the
additional path here, then update this manifest:

```bash
git clone https://github.com/milind-soni/OpenMausBot.git /tmp/omb
cd /tmp/omb && git checkout c02f615769dfce9468d0ef84b2b26bee1ecacd49
cp -r <path> /home/z/my-project/vendor/openmausbot/<path>
```

## License compliance

- Upstream is Apache 2.0. The full license text is kept at `LICENSE`.
- The upstream `NOTICE` (copyright and adapted-work attribution, including
  T3 Code MIT-licensed adaptations) is kept unmodified at `NOTICE`.
- No upstream file in this snapshot has been modified. Lead-Reach-specific
  integration code lives separately in `src/lib/openmaus/` and carries its own
  attribution headers.
- This directory is excluded from Lead-Reach's `tsc` and `eslint` runs
  (reference library, not compiled code); bridges in `src/lib/openmaus/` are
  the compiled, tested surface.

## How Lead-Reach uses this snapshot

- `src/lib/openmaus/` ports the pure algorithms (SKILL.md parse/validate,
  skill-fit word-share ranking, GLM endpoint map, AI ranking, portable
  package/team format) into the platform.
- `src/app/api/openmaus/` exposes them: skill catalog + sync + import, team
  playbook import, decision routing for Ask AI.
- The 12 built-in skills are synced into the `AgentSkill` table, so every
  workforce agent serving users can load them.
- Platform development agents: read `AGENTS.md`, `docs/`, and `DESIGN.md`
  here for upstream patterns (approval levels, decision model, routine
  schedules, connector scopes) when extending Lead-Reach.
