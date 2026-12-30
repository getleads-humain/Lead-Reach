# Agent Deck Integration — Runbook

> **What it is.** [Agent Deck](https://github.com/asheshgoplani/agent-deck)
> is a terminal session manager for AI coding agents: run many agent
> harnesses (Claude Code, Codex, Gemini CLI, OpenCode, Kimi, Pi, …) side by
> side in tmux sessions, jump between them, and hand work from one to
> another. Single Go binary + TUI + CLI + web UI. MIT. Vendored at
> `vendor/agent-deck/` (see `vendor/agent-deck/PROVENANCE.md`).

## Install / verify

```sh
scripts/install-superpowers.sh          # binary → vendor/local/bin (+ static tmux 3.8a if no root tmux)
scripts/agent-deck version              # Agent Deck v1.16.48
scripts/deck-setup.sh                   # create 'leadreach' profile + launch standard sessions
scripts/agent-deck                      # open the deck TUI
scripts/agent-deck web                  # browser UI (http://127.0.0.1:8420/?token=...)
```

tmux is **required** for sessions. On hosts without root the installer drops
a static tmux 3.8a (tmux/tmux-builds project) into `vendor/local/bin`; the
`scripts/agent-deck` wrapper puts it on PATH automatically.

## The agent-to-agent loop (what platform-dev agents actually use)

```sh
scripts/agent-deck launch . -c claude          # start a session on this repo (or -c codex/gemini/shell)
scripts/agent-deck ls                          # list sessions (id, status, harness)

# Hand work from one agent to another:
scripts/agent-deck session send <id> "Review src/lib/blood-browser.ts for SSRF gaps"
scripts/agent-deck session output <id>         # read the agent's last answer
scripts/agent-deck session wait <id>...        # block until sessions record completion
scripts/agent-deck session handoff <id>        # build a cross-tool handoff prompt (read-only)
scripts/agent-deck session fork <id>           # fork a conversation to try another direction
```

Verified end-to-end in this repo (`scripts/verify-superpowers.cjs`):
launch → send `echo …` → `session output` returns the pane text → cleanup.

## Fleet conventions for this repo

- **Profile:** `leadreach` (created by `scripts/deck-setup.sh`, idempotent).
- **Group:** `platform` — all Lead-Reach sessions live in one group; the TUI
  opens scoped to it via `scripts/agent-deck -p leadreach -g platform`.
- **Harness detection:** `deck-setup.sh` only launches harnesses present on
  PATH; the `shell` session is always available (useful for tmux-backed
  long-running tasks even with no coding harness installed).
- **Per-session extras:** agent-deck supports per-session git worktrees and
  MCP servers from its picker — see `vendor/agent-deck/docs/guide/worktrees.md`.
- **Official skill:** `vendor/agent-deck/skills/agent-deck/` carries upstream's
  own agent-facing reference (CLI + config + troubleshooting) — point any
  coding agent there for the full command surface.

## Why the platform benefits

- **Parallel workstreams without context thrash:** one agent plans, another
  builds, another reviews — each in its own session with live status
  (running / waiting for you / idle / error).
- **Work handoff with full context:** `session send` types into a running
  session; `session handoff` carries a conversation into a fresh harness.
- **Agents start agents:** an agent can run `launch` itself and read the
  result with `session output` — the pattern behind Lead-Reach's
  workforce/ops loops (reference implementation:
  `vendor/agent-deck/internal/session/conductor_bridge.py`).
- **Reach from anywhere:** `agent-deck web` serves the whole deck in a
  browser (token-gated, binds 127.0.0.1 by default).

## Security notes

Agent Deck is a research preview: **you secure your setup**. The web UI is
token-gated and binds to 127.0.0.1 by default — do not expose it without
reading `vendor/agent-deck/docs/guide/security.md`. Sessions run with your
permissions on your machine.

## Failure modes (by design)

- No tmux → installer fetches the vendored static build; wrapper prepends it.
- No harness binaries (fresh sandbox) → only `shell` sessions launch; all
  other commands still work.
- Binary missing → wrapper prints the installer hint and exits non-zero.
