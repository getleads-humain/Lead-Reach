# The website

The landing page at `/` and the documentation at `/docs`, as static files. Needs Node 22 or newer. Building it never needs Blood, and building the browser never needs this.

```sh
cd apps/web && npm ci && npm run dev      # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run build` | Writes the site to `out/`. `npm start` serves it as a static host would |
| `npm run check` | Lint, build, types, and every link and anchor. Run it before each push |
| `npm test` | Tabs, search, themes, phone menu, layout shift, contrast and width, in Chrome |
| `npm run test:samples -- --bin PATH` | Runs the landing page's examples against the browser and records which pass |
| `npm run test:render -- --bin PATH --out DIR` | Compares the site in Blood Browser and in Chrome, with pictures of both |
| `npm run shots` | Pictures at 1440, 768 and 390 px in both themes, in `shots/` |
| `npm run art` | Redraws `public/art`. `node scripts/wordmark.mjs` redraws the footer's word |

The last five but `art` need Chrome, and Playwright from `(cd tests/cdp && npm ci)`.

## Where things come from

- **Look:** `design/DESIGN.md` is the rulebook. Tokens are in `styles/brand.css`, the landing page in `styles/home.css`, Fumadocs' theme in `app/docs/docs.css`. `design/` isn't part of the built site.
- **What works and what doesn't:** `docs/SUPPORT.md`, at the root. Edit it there.
- **Examples:** `examples/`. A tab appears only while its file is the one that last passed `test:samples`, so MCP appears when its sample exists and passes. Selenium needs `--python` with `selenium` installed; without it the run fails and drops the tab.
- **Comparison with headless Chromium:** `bench/results/final`, with up to three finished runs in it: `demo/raw.jsonl` from `bench/demo.sh`, `pages/` (recorded real pages; the recordings aren't in this repository), and `full/` (`raw.jsonl` and `gates.json`) from `bench/final.sh`. The section shows whatever is there, says what each browser waited for, and shows a browser that failed a task as having failed. Without the directory there is no section. A smoke, quick, dirty, unfinished or contended run fails the build.
  To look at the section before there is a result: `node tests/sample-bench.mjs /tmp/sample && BENCH_SAMPLE=1 BENCH_DIR=/tmp/sample npm run build`. Those figures are made up, and an ordinary build refuses them.
- **Documentation:** `content/docs`, in MDX. Callouts, cards, steps and tabs work without an import. Each page also exists as Markdown at its address plus `.md`; `/llms.txt` lists them and `/llms-full.txt` holds them all.

## Decisions

- **The landing page has no framework script.** It's a page of Next's pages router with its runtime turned off (`unstable_runtimeJS`), because the App Router can't leave it out. `public/site.js` (2 KB) does tabs, copying and the theme. The docs are an ordinary App Router app.
- **Links between the two load a new page,** so neither's styles reach the other.
- **Analytics are off unless the build has a `DATABUDDY_CLIENT_ID`.** Only the published site does, from its host's settings, so the ID isn't in this repository.
- **Fonts are plain `@font-face` rules** with a fallback of the same metrics, so nothing moves when they arrive.
- **Nothing hides until it's scrolled to.** Printing or capturing the whole page shows everything.
