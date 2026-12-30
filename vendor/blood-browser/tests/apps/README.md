# Script app gates

From the repository root with Node 24, Chrome and Blood on PATH:

```sh
tests/apps/build.sh
blood build tests/apps -o /tmp/probe
tests/apps/run.mjs chrome
tests/apps/run.mjs eval --bin /tmp/probe
tests/apps/run.mjs page --bin /tmp/probe
```

Everything generated lives under `$BB_LAB` (default ~/.cache/bb-lab). The
runner reuses the lab's server, Chrome driver, package lock, build and route
manifest for the 13 journal apps (26 route tests, **not** 26 new frameworks).
The expected ordered article text comes from the lab's deterministic fixture
data; it includes the body and, where rendered, the author. All comparisons
are exact textContent arrays in document order. No baselining from Blood.
The 66 additional cases live in cases.mjs and build.mjs. The build uses
`../corpus/apps/build.sh`, then a separate lock (including a compatible Lezer
for Parcel) so React 18, Vue 3, React Router 7 and Svelte 5 can coexist with the newer
versions. `build.sh --reuse` only regenerates these 66 with matching installed dependencies; it rejects a stale or missing lab before changing files and tells you to run without `--reuse`.
Use `--suite corpus` or `--suite extra` to run a subset. Also: `--filter REGEX`, `--jobs N`, `--shard 1/4`, `--out FILE`. Use `--table` to print per-framework results. Default report:
`$BB_LAB/script-MODE.json`. Nonzero exit on any failure.

The default 66 extra cases remain dependency-safe: `thermometer` and `receipt` use Svelte 5 with `compatibility: { componentApi: 4 }`; no Svelte 4 package is present in the current manifest or lockfile.

Maintainers can opt into genuine native Svelte 4 coverage without installing or executing legacy modules here. First create a trusted historical lab from the pre-removal main build in a separate location, then build this checkout against its already-produced fixture bundles:

```sh
git worktree add /tmp/blood-svelte4 29e1a69bab36f8d6fffadf4e03865dceb7f3dcb5
(cd /tmp/blood-svelte4 && BB_LAB=/tmp/apps-v4-main tests/apps/build.sh)
BB_LAB=/tmp/apps-current BB_APPS_SVELTE4_LAB=/tmp/apps-v4-main tests/apps/build.sh
BB_LAB=/tmp/apps-current tests/apps/run.mjs chrome --suite extra --filter '^thermometer$|^receipt$|^svelte4-thermometer$|^svelte4-receipt$'
```

The opt-in gate validates the old lab's installed lock metadata (`svelte4` 4.2.20), its legacy manifest metadata, and the two prebuilt `index.html`/`app.js` files before copying them under the distinct `svelte4-thermometer` and `svelte4-receipt` IDs. It fails clearly if the trusted input is absent or wrong; it never runs Node from that lab, downloads packages, or changes the current lockfile.


* chrome: fresh offline browser context, WebGL disabled; wait for load, quiet
  network for 350 ms and frames. Fail on uncaught page exceptions or timeout.
* page: fresh Blood process + real loopback I/O per test; scripts enabled.
  Wait for load and 350 ms of tasks. Fail on any Host note (also catches
  resource errors), outstanding unhandled rejections, timeout or crash.
  Inspect the tree in Blood, not with another script, so a broken querySelector
  binding can't hide an otherwise successful render.
* eval: **diagnostic only**. Parse the shell offline, install web bindings,
  run a standalone bundle with eval_script, drain JS jobs, inspect the DOM.
  No event loop or network; fetch-dependent apps won't finish. Not for
  multi-file exports, module graphs or inline-only scripts.
