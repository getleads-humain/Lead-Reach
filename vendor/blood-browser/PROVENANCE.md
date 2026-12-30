# Vendored Snapshot — Blood Browser

This directory is a **curated, license-compliant snapshot** of the upstream
repository [context-dot-dev/blood-browser](https://github.com/context-dot-dev/blood-browser),
vendored into Lead-Reach so that the platform, its AI agents, and the agents
that develop the platform can use its capabilities directly from this codebase.

## Upstream snapshot

| Field | Value |
| --- | --- |
| Repository | https://github.com/context-dot-dev/blood-browser.git |
| Commit | `321052fe40ef2566a58e380ed83c52009b7f9f73` (main) |
| Release used at runtime | `blood-browser 0.1.12` (installed to `vendor/local/bin/blood-browser` by `scripts/install-superpowers.sh`) |
| Upstream tagline | A headless browser written from scratch in Blood — HTML, Markdown, screenshots, Playwright, Puppeteer, Selenium and MCP in one file. No Chromium inside. |
| License | MIT (`LICENSE`); `UNICODE-LICENSE.txt` and `THIRD-PARTY.md` carried unchanged |
| Vendored on | 2026-12-30 |

## Deviations from upstream

None — byte-fidelity source snapshot. Only `.git/` (nested repo) and the
upstream `bench/` runtime artifacts were excluded; `install.sh`,
`workspace.blood`, docs and sources are unchanged.

## Why it is here (who benefits)

| Consumer | How |
| --- | --- |
| **AI agents serving users** (Sage web-research, Scout prospect-discovery, deep-crawler, company-verifier, every `webRead` caller) | `src/lib/agent-reach-bridge.ts` falls back to Blood Browser when the direct fetch returns nothing (JS-rendered/SPA pages). Blood executes the page's JavaScript in its own engine and returns finished HTML/Markdown. |
| **browser-service** (mini-service on :5330) | `POST /blood` renders a URL to HTML/Markdown/links/screenshot through the Blood engine — a fast, low-memory alternative to the Puppeteer pool. |
| **Platform-development agents** (Claude Code, Codex, … working on this repo) | `scripts/blood` wrapper + `AGENTS.md` superpowers section: read pages, take screenshots, extract structured data, or run `mcp` as an MCP server. |
| **This agent sandbox itself** | Blood replaces heavy Chromium launches for browsing; works headless in the sandbox with zero setup. |

## Runtime integration points

- `src/lib/blood-browser.ts` — TypeScript engine adapter (binary resolution, SSRF guard, spawn/timeout, all subcommands).
- `src/lib/agent-reach-bridge.ts` — `webRead()` METHOD 1b fallback.
- `mini-services/browser-service/index.ts` — `POST /blood` route.
- `scripts/blood` — shell wrapper (vendored binary → PATH → `npx -y @context-dot-dev/blood-browser`).
- `scripts/install-superpowers.sh` — installs the release binary (AVX2 required on x86-64).

## Updating

Re-run `scripts/install-superpowers.sh` for the binary, and re-clone + re-trim
for the source snapshot (`.git/` and `demos`-style heavy assets excluded),
then update the commit hash above.
