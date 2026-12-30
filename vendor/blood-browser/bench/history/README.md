# Recording a checkpoint

`targets.jsonl` is append-only. It is independent of the old quick-run
`../history.jsonl`. Use the same clean 8-core EPYC host, fonts, browser
versions, corpus, pinned clients and build options. Run the public demo
(`bench/demo.sh --run`) after a substantial integration, not every commit.
Keep rejected attempts. Never substitute rounds from another invocation.

On the measurement machine, with this revision of the reporting helper:

```sh
node bench/history/record.mjs "$DEMO_DIR"
```

This reads the public demo JSONL and prints a bounded-schema history line
comparing Blood with chrome-headless-shell. It rejects a supposedly valid
window if steal exceeded 1%. A rejection or startup refusal isn't a slow
result and doesn't receive invented timing.

Review the output before appending. Archive the public demo's raw.jsonl
and results.md under `bench/results/epyc-REV/`, where REV is the first
eight characters of the measured commit. Rebuild the
tables from the repository root:

```sh
node bench/history/table.mjs bench/history/targets.jsonl >bench/history/targets.md
node --test bench/history/test.mjs
```

Read the coverage and gate status before comparing revisions. A change in
mix can change the median without changing any individual page's speed.
For causal attribution, run matched builds and the separate identity checks
described in [BENCHMARKS.md](../../docs/BENCHMARKS.md).

Before committing an idle guest to a long run, use
`timeout 55 node bench/history/host.mjs`. It refuses an already-busy
machine and then checks two consecutive ten-second all-core windows.
Require ≥95% busy and ≤1% steal on both. Do not start a benchmark
during the probe. Allow the load average to fall again; the harness
does this automatically. A preflight pass cannot waive the per-window
checks. If it fails, leave the guest for later; do not shop among
benchmark results.
