# Canvas 2D probes

Run from the root with Blood on PATH. The probe is a test binary; the engine
itself has no file or network capabilities. One new Page per script. The
adapter serves only the local WPT image and canvas resource directories,
responding to request messages through the normal page loader. The Chrome
comparison uses tests/lab/cdp.mjs, never Chrome in the implementation.

    blood test pkg/engine/web -k canvas
    blood build canvasprobe.main -o /tmp/cv
    export CANVAS_FONT=/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf
    time timeout 150 node tests/canvas/suite.mjs /tmp/cv compare
    time timeout 260 node tests/canvas/suite.mjs /tmp/cv wpt /tmp/cwpt
    time timeout 120 node tests/canvas/suite.mjs /tmp/cv charts /tmp/chart-fixture/node_modules

Use WPT 38815ba225aac5315b7a87d3f9e300f48053e2e7 (tests/lab/wpt.json).
A sparse checkout of html/canvas and images suffices. For the charts, in
/tmp/chart-fixture, run:

    npm install --ignore-scripts --no-audit --no-fund chart.js@4.4.7 echarts@5.6.0 d3@7.9.0 uplot@1.6.31

No fixture sources or external bundles are checked in.

## What counts

* **WPT subset**, not a full wptserve run. Select generated non-reference HTML
  in html/canvas/{element,offscreen} with inline async_test, test or
  promise_test. Run the scripts on the original parsed markup, not rewritten
  assertions. Use WPT's canvas pixel helpers, local assertion/registration
  functions and an explicit call to the canvas test callback in place of
  loading testharness.js and waiting for window load. Run jobs and pump local
  resources before reading status. Count a page only if tests were registered
  and all completed successfully. JS exceptions, unimplemented helpers,
  incomplete promises, limits and probe errors are failures. This excludes
  reftests, manual tests, separate worker scripts and hand-written pages.
  No claim about worker isolation or the real testharness lifecycle.
* **compare** runs 26 variants each of 12 scenes on both engines. In order:
  rectangles, transformed rounded rectangles, elliptical arcs, dashed cubics,
  Path2D with a clip, linear/radial/conic gradients, compositing, shadows,
  filters and image/pattern sampling. Read all 64×48 straight RGBA pixels.
  Mean absolute error (MAE) is the absolute byte difference averaged over
  all four channels and pixels, range 0–255. Report exact script matches,
  scripts with MAE ≤1 and pixels with any channel off by more than 8.
* **charts** loads each real JS bundle and draws the same fixture in Blood and
  Chrome. Separately records the canvas and Path2D operations in Chrome and
  replays them in Blood, to isolate JS/DOM failures. Each fixture compares
  160×100 straight RGBA. No animations, legends or axis labels; the fixtures
  are a D3 basis spline, Chart.js bars with BasicPlatform, an ECharts doughnut
  and a uPlot line. This is not a general application compatibility result.

## Implementation notes

* Drawing state lives in the generated per-realm arenas. The Host registry maps
  (document, node) to its context; HTML wrappers and their contexts are rooted.
  Offscreen contexts, styles and ImageData views use the bindings trace hook.
  During page paint the arenas are parked in each document's runtime. Snapshot
  into reusable picture slots just before the screenshot, not after each call.
* Store the default path in device space and Path2D in user space. Transform
  the default path back for stroking or painting with the current brush.
  Unbounded compositing modes use a raster layer covering the entire clip.
  Canvas shadows and sources composite separately. Pixel transfers operate
  on checked view slices without consulting JS properties or drawing state.
* Raster defaults to premultiplied RGBA8. Float16 contexts retain half channels
  for solid ink, compositing and ImageData transfers. Layers, filters, shadows,
  gradients, bitmap sources and presentation still use byte intermediates.
  Encoders export sRGB. Video has only the page's available picture, not
  a live decoder. Advanced tentative CanvasFilter objects and extended text
  selection/glyph APIs are outside the current IDL. Font loading, animated
  images and cross-origin decisions depend on the page and loader packages.

## Release measurements, 2026-12-24

At c13caff, Chrome 151.0.7922.108, Liberation Sans and the revisions and
commands above. Times are wall clock for the comparison commands, not isolated
drawing speeds. No probe crashes.

| Run | Result | Seconds |
| --- | --- | ---: |
| WPT element | 1,006/1,140 pages (88.25%) | |
| WPT offscreen | 963/1,072 pages (89.83%) | |
| WPT combined | 1,969/2,212 (89.01%) | 6.652 |
| Chrome compare | 103/312 exact; 312/312 MAE ≤1; overall MAE 0.12232 | 2.174 |
| Charts (direct / replay MAE) | D3 0.446/0.446, Chart.js 0.031/0.031, ECharts 0.453/0.453, uPlot 0.410/0.410 | 1.250 |

7,918 of 958,464 pixels (0.826%) had at least one channel off by more
than 8; MAE ≤1 doesn't mean there are no visible edge differences. Of the
243 failing selected WPT cases, 114 were in text (notably missing FontFace,
document.fonts.ready and experimental TextMetrics methods), 45 in color-type
(mostly actual float16 storage), 22 in filters and 12 in paths. Image load
timing, missing support APIs and test adapter limitations also count against
these results. The generated async_test groups alone passed 916/969 and
845/875 respectively.
