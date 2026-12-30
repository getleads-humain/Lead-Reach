# Vendored Snapshot — Agent Deck

This directory is a **curated, license-compliant snapshot** of the upstream
repository [asheshgoplani/agent-deck](https://github.com/asheshgoplani/agent-deck),
vendored into Lead-Reach so that the AI agents that run and develop this
platform can orchestrate themselves from this codebase.

## Upstream snapshot

| Field | Value |
| --- | --- |
| Repository | https://github.com/asheshgoplani/agent-deck.git |
| Commit | `eb5ffc35052c25a2d86c6765f067342266eccd3d` (main) |
| Release used at runtime | `Agent Deck v1.16.48` (installed to `vendor/local/bin/agent-deck` by `scripts/install-superpowers.sh`) |
| Upstream tagline | Terminal session manager for AI coding agents. One TUI for Claude, Gemini, OpenCode, Codex and more. |
| License | MIT (`LICENSE`) |
| Vendored on | 2026-12-30 |

## Deviations from upstream

None — byte-fidelity source snapshot. Only `.git/` (nested repo, 158 MB) and
`demos/` (131 MB of demo GIFs/videos) were excluded; sources, docs, the
official agent skill (`skills/agent-deck/`), examples and config references
are unchanged.

## Why it is here (who benefits)

| Consumer | How |
| --- | --- |
| **AI agents developing the platform** | One command starts parallel agent sessions on this repo, passes work between harnesses (`session send` / `session handoff`), reads another agent's answer (`session output`), and watches completions (`session wait`). Documented in `AGENTS.md` → "Platform superpowers". |
| **Platform operators / humans** | `scripts/agent-deck` opens the deck TUI (or `agent-deck web` for the browser UI) over every running agent session on this project. |
| **Conductor patterns** | `internal/session/conductor_bridge.py` and `internal/send/` are the reference for Lead-Reach's own workforce/ops agent loops. |

## Runtime integration points

- `scripts/agent-deck` — shell wrapper: resolves `vendor/local/bin/agent-deck`,
  prepends `vendor/local/bin` to PATH so the vendored static tmux (3.8a,
  tmux-builds project) is found on hosts without root.
- `scripts/deck-setup.sh` — creates the `leadreach` profile and launches the
  standard platform sessions (shell + any harnesses detected on PATH).
- `scripts/install-superpowers.sh` — installs the release binary + static tmux.
- `docs/agent-deck-integration.md` — full runbook.

## Updating

Re-run `scripts/install-superpowers.sh` for the binary and re-clone + re-trim
for the source snapshot, then update the commit hash above.
