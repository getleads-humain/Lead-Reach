# React color animation benchmark

A local renderer benchmark for a mounted React production bundle and an equivalent direct-DOM control. The page has a 900×800 CSS-pixel viewport and a 50-column grid of 16px tiles with 1px gaps. At 2,000 tiles the grid has 40 rows and fits inside the 800px viewport. The fixture accepts up to 2,300 fully visible tiles at this geometry.

## Setup and run

Prerequisites are the Blood compiler/toolchain, Node 24 or newer, and Chrome on `PATH` (`google-chrome` by default, or set `CHROME` for the CDP helper). From the repository root, build Blood and install the locked fixture dependencies:

```sh
./bench/setup.sh --speed
npm ci --prefix bench/color-animation --ignore-scripts --no-fund --no-audit
npm run --prefix bench/color-animation build
```

Run three rounds against system Chrome and `out/blood-browser`:

```sh
COUNT=2000 WARMUP=750 DURATION=2500 CAPTURES=10 ROUNDS=3 \
  node bench/color-animation/run.mjs
```

`ENGINES` selects comma-separated engines, and `BLOOD_BIN` selects a Blood binary for A/B comparison:

```sh
ENGINES=blood BLOOD_BIN=/path/to/blood-browser node bench/color-animation/run.mjs
```

## What it measures

The page renders once per `requestAnimationFrame`. React cases use a production React bundle and synchronous `flushSync(root.render(...))`; DOM cases assign the same inline `backgroundColor` values directly. Warmup renders are performed before timing. Reported rAF FPS is commit/callback throughput, not display refresh FPS.

With `CAPTURES`, the harness performs deterministic post-run `window.renderFrame()` updates followed by CDP `Page.captureScreenshot`. `captureMs` is host-clock update plus CDP PNG capture time, excluding PNG decode/validation. This is a rendered-output-path measurement, separate from rAF throughput.

Controls are `dom`, `react`, and `react-one` where only tile zero changes. `unique=0` uses one changing shared color; `unique=1` uses a 24-bit per-tile color mapping. Final and captured PNGs are checked at first, middle and last tile centers against expected RGB values.
