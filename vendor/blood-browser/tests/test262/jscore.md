# JavaScript core execution — 2026-12-24

Engine `a41d58d`, including main `3835134`; Linux, 8 vCPU. Test262 at
`3bdf15a6e251c469fea90cc613486b84272785a7`. This is a selection of complete
directories, **not all of Test262**. Strict and non-strict variants count separately.

```sh
export PATH="$HOME/.blood/bin:$PATH"
timeout 120 blood check
timeout 180 blood test pkg/engine/js
python3 -B tests/test262/opcodes.py
timeout 260 tests/test262/bundles.sh
timeout 180 tests/test262/run.py --no-build --full language annexB/language \
  built-ins/Promise built-ins/Function built-ins/Array built-ins/Object \
  --report out/core-full.json
```

The bundle probe builds the release driver first. Without that step omit
`--no-build`. The Python runner requires PyYAML. It checks out the pinned suite
under the ignored third-party directory on first use. A nonzero exit is expected
if there are failures; inspect the JSON for the directory totals and each failed
path, mode, first diagnostic and elapsed nanoseconds. A batch normally runs 16
variants, each in a fresh runtime. After a process failure, the driver records
the first incomplete variant and restarts the rest. To isolate one variant per
process use `--batch 1`. Shards are zero-based, by sorted file before expansion
into variants, e.g. `--shard 0/8`. Use a separate report path for each shard.
`--full` attempts even the features in the explicit skip list at the top of
`run.py`. The run above skipped zero variants.

| Directory | Passed | Run |
|---|---:|---:|
| language | 44,748 | 45,015 |
| annexB/language | 888 | 895 |
| built-ins/Array | 6,139 | 6,139 |
| built-ins/Function | 893 | 893 |
| built-ins/Object | 6,809 | 6,809 |
| built-ins/Promise | 1,466 | 1,466 |
| Total | 60,943 | 61,217 |

175 unit tests passed. No process traps or batch timeouts in this selection.
The 274 failed variants break down as follows:

- 187 import or module cases, including import phases and attributes.
- 45 parse failures: 34 decorators, four field-accessor grammar variants and
  seven Annex B call-expression assignment targets.
- 42 runtime limits: 34 tail-call tests (the VM deliberately uses ordinary
  calls) and eight exhaustive regexp literal variants. A limit is a failure,
  not a skip. The driver sets a one-second script deadline and 64 MiB heap
  budget per variant.

The independent bundle smoke test loads pinned production code on offline
`web.Page` instances, using actual page globals and timers. One run observed
React 19.2.4 creating a span (3.14 ms), ReactDOM exposing createRoot (7.00 ms),
Vue 3.5.27 (8.71 ms), and jQuery 3.7.1 (6.38 ms). These are single cold probe
measurements including file read and page setup, not rendering benchmarks or
comparisons with another engine.
