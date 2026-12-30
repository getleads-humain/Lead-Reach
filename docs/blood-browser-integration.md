# Blood Browser Integration — Runbook

> **What it is.** [Blood Browser](https://github.com/context-dot-dev/blood-browser)
> is a headless browser **written from scratch in the Blood language** — a whole
> browser in one ~26 MB file with **no Chromium inside**. It runs the page's
> JavaScript and hands you finished HTML, Markdown, links, JSON extracts,
> screenshots and PDFs. It also speaks **CDP** (Playwright/Puppeteer),
> **WebDriver** (Selenium) and **MCP**. All credit for the browser belongs to
> its authors (Context.dev, MIT). Vendored at `vendor/blood-browser/`
> (see `vendor/blood-browser/PROVENANCE.md`).

## Install / verify

```sh
scripts/install-superpowers.sh      # installs release binary → vendor/local/bin
scripts/blood version               # blood-browser 0.1.12
scripts/blood html example.com      # finished HTML (JS executed)
scripts/blood markdown example.com  # clean Markdown
scripts/blood links example.com     # every link
scripts/blood extract example.com --spec '{"headline":"h1"}'
scripts/blood screenshot example.com -o page.png --full-page
scripts/blood pdf example.com -o page.pdf
```

Requires Linux x86-64 + AVX2 (sandbox has it), glibc ≥ 2.28, or Apple silicon.
No Chrome download, no drivers, nothing else.

## Where it is wired in

| Layer | File | Behaviour |
| --- | --- | --- |
| Agent bridge | `src/lib/agent-reach-bridge.ts` → `webRead()` | Fallback chain: **direct fetch → Blood Browser (JS-rendered) → Jina Reader**. When a plain HTTP GET returns an empty SPA stub, Blood executes the JS and returns real content. Every consumer benefits automatically: Sage (web-research), Scout (prospect-discovery), deep-crawler, company-verifier, `/api/channels/browser`, sales-intelligence, competitive-intel, meeting-prep, … |
| Engine adapter | `src/lib/blood-browser.ts` | `bloodRead()` / `bloodLinks()` / `bloodExtract()` / `bloodScreenshot()` + binary resolution + SSRF guard (`assertSafeUrlSync` — same barrier as every other fetch path) + hard timeouts + graceful skip when the binary is absent. |
| browser-service | `mini-services/browser-service/index.ts` → `POST /blood` | `{ url, mode: markdown\|html\|links\|extract\|screenshot, spec?, outPath?, fullPage? }` — fast no-Chromium path beside the Puppeteer pool (port 5330). |
| CLI for agents & devs | `scripts/blood` | Wrapper: vendored binary → PATH → `npx -y @context-dot-dev/blood-browser`. |
| Env override | `BLOOD_BROWSER_BIN` | Point the adapter at a custom binary location. |

## Bridges for existing scripts

```sh
scripts/blood serve --cdp          # Playwright: chromium.connectOverCDP('http://127.0.0.1:9222')
scripts/blood serve --cdp          # Puppeteer: puppeteer.connect({ browserURL: 'http://127.0.0.1:9222' })
scripts/blood serve --webdriver    # Selenium:  webdriver.Remote('http://127.0.0.1:9222', options=ChromeOptions())
scripts/blood serve                # plain HTTP API from any language
scripts/blood mcp                  # MCP server (stdio) for Claude Code / Codex / Cursor
```

Keep your Playwright/Puppeteer/Selenium script and change one line —
the connection target. Memory footprint for a 933-page crawl: **29 MB**
(headless Chromium: 1,011 MB); launch-to-screenshot on a small page: ~20 ms.

## Why the platform benefits

- **Agents serving users** read JS-heavy sites they previously couldn't
  (client-rendered company sites, SPAs) — no third-party reader service needed.
- **Zero-Chromium browsing** in tight sandboxes: 26 MB binary, milliseconds to
  launch, 34× less memory than headless Chromium for crawls.
- **Agents developing the platform** can verify UI behaviour, take screenshots
  of pages, and extract structured data without installing Playwright browsers.

## Failure modes (by design)

- Binary missing (fresh clone without `scripts/install-superpowers.sh`) →
  `bloodRead` returns `{ success: false, error: '... not available ...' }`
  and every caller falls through (Jina / Puppeteer / direct). Nothing crashes.
- SSRF-guarded URLs (localhost, private ranges, metadata IPs) are refused
  before the engine is ever spawned.
- Timeouts: 25–45 s per command; output capped (200 KB read / 32 MB buffer).
