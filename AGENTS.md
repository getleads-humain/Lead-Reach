<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Platform superpowers (vendored agent tools)

Two upstream agent tools are vendored into this repo and available to every
agent working on it. If `vendor/local/bin/` is empty, run
`scripts/install-superpowers.sh` once (downloads release binaries; no root needed).

### Blood Browser — no-Chromium browsing (`scripts/blood`)

Headless browser written from scratch in Blood: HTML, Markdown, screenshots,
PDF, links, extraction, plus CDP (Playwright/Puppeteer), WebDriver (Selenium)
and MCP in one file. Upstream https://github.com/context-dot-dev/blood-browser
(MIT), source at `vendor/blood-browser/`, runbook at
`docs/blood-browser-integration.md`.

```sh
scripts/blood markdown https://example.com          # finished Markdown (JS executed)
scripts/blood html <url>                            # finished HTML
scripts/blood screenshot <url> -o page.png --full-page
scripts/blood extract <url> --spec '{"headline":"h1"}'
scripts/blood serve --cdp                           # Playwright/Puppeteer bridge (:9222)
scripts/blood mcp                                   # MCP server (stdio)
```

Platform runtime: `webRead()` in `src/lib/agent-reach-bridge.ts` falls back to
Blood (via `src/lib/blood-browser.ts`) when a plain fetch returns an empty
SPA stub; browser-service exposes `POST /blood`. Prefer `scripts/blood` over
launching Chromium for any quick read/screenshot/extract in this sandbox.

### Agent Deck — orchestrate agent sessions (`scripts/agent-deck`)

Terminal session manager for AI coding agents: many harnesses (Claude, Codex,
Gemini, OpenCode, shell) in tmux sessions, one TUI/CLI/web UI, with agent-to-agent
work handoff. Upstream https://github.com/asheshgoplani/agent-deck (MIT),
source at `vendor/agent-deck/`, runbook at `docs/agent-deck-integration.md`.

```sh
scripts/deck-setup.sh                               # 'leadreach' profile + standard sessions
scripts/agent-deck launch . -c shell                # start a session on this repo
scripts/agent-deck session send <id> "task text"    # hand work to a running session
scripts/agent-deck session output <id>              # read its last answer
scripts/agent-deck session handoff <id>             # cross-tool handoff prompt
scripts/agent-deck                                  # deck TUI   |   scripts/agent-deck web → browser UI
```

Use it for parallel workstreams (plan/build/review in separate sessions) and
for agent-starts-agent flows. Upstream's own agent reference lives at
`vendor/agent-deck/skills/agent-deck/`.
