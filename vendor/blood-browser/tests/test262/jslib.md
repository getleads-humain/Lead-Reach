# JS library checks

Pinned test262 `3bdf15a6e251c469fea90cc613486b84272785a7`, release jsprobe. A case is a strict, sloppy or single-mode variant. Skips are excluded from both denominators. No test expectations or timeouts changed.

Baseline: `f604008` with the missing tests/test262 workspace member restored, before the first library install. After: `24d2f5e`. These are integration results: main also gained compiler, class, async, numeric and other runtime work during this interval. In particular arguments mapping, switch, generators, promises and eval account for many passes. The later runner exposes real secondary realms and ArrayBuffer detachment.

From the repository root with Blood on PATH:

```bash
python3 tests/test262/run.py built-ins/{Map,Set,WeakMap,WeakSet,WeakRef,FinalizationRegistry,Proxy,Reflect,Iterator,Array,Object,Function,Error,DisposableStack,AsyncDisposableStack} language/statements/class built-ins/{ArrayIteratorPrototype,MapIteratorPrototype,SetIteratorPrototype,AsyncFromSyncIteratorPrototype,AsyncIteratorPrototype,SuppressedError} built-ins/AggregateError built-ins/{encodeURI,encodeURIComponent,decodeURI,decodeURIComponent} --report out/lib-results.json
python3 tests/test262/collections_bench.py
```

Directory | Before | After | Skipped
---|---:|---:|---:
AggregateError | 2/50 | 50/50 | 0
Array | 142/6139 | 6139/6139 | 0
Array/fromAsync | 0/194 | 194/194 | 0
ArrayIteratorPrototype | 10/48 | 48/48 | 0
AsyncDisposableStack | 0/208 | 208/208 | 0
AsyncFromSyncIteratorPrototype | 0/76 | 76/76 | 0
AsyncIteratorPrototype | 0/26 | 26/26 | 0
DisposableStack | 0/186 | 186/186 | 0
Error | 14/186 | 186/186 | 0
Error/prototype/stack | 0/70 | 70/70 | 0
FinalizationRegistry | 0/94 | 94/94 | 0
Function | 52/893 | 893/893 | 0
Iterator | 18/1446 | 1446/1446 | 0
Map | 0/410 | 410/410 | 0
Map/groupBy | 0/31 | 31/31 | 0
MapIteratorPrototype | 0/22 | 22/22 | 0
Object | 4/6807 | 6807/6807 | 2
Object/groupBy | 0/35 | 35/35 | 0
Proxy | 0/606 | 606/606 | 1
Reflect | 0/306 | 306/306 | 0
Set | 0/766 | 766/766 | 0
SetIteratorPrototype | 0/22 | 22/22 | 0
SuppressedError | 0/44 | 44/44 | 0
WeakMap | 0/281 | 281/281 | 0
WeakRef | 0/58 | 58/58 | 0
WeakSet | 0/170 | 170/170 | 0
decodeURI | 0/110 | 108/110 | 0
decodeURIComponent | 0/112 | 110/112 | 0
encodeURI | 0/62 | 62/62 | 0
encodeURIComponent | 0/62 | 62/62 | 0
language/statements/class | 1372/8824 | 8743/8824 | 6

Nested rows are part of the parent totals. Three built-in variants and six class variants are skipped by the runner.

Release run: 2m58.741s including build, 27,929/28,014 (1,614/28,014 before).
The library, Array, Function, Object and error/iterator prototype directories
together passed 18,844/18,844 runnable variants. Four additional URI decoder
variants hit the runner's 1s limit walking the four-byte Unicode range. The
81 class failures include 23 decorator/auto-accessor parse cases; the others
are concentrated in private elements and derived-constructor control flow.
Keep the pinned runner limits, and don't accept decorators just to parse the
syntax without implementing the proposal.

The baseline was run in groups with the same executable (primary directories,
additional iterator prototypes and SuppressedError, AggregateError, URI
functions). The command above takes the union. Failed variants are in the
JSON report. The runner exits nonzero when any fail.

## Collection design and speed

Map and Set share a linear-probed table and an insertion log in a traced
list. Holes retain their insertion serial, not the key or value. A live
cursor uses its index normally and binary-searches the serial after
compaction. Weak maps instead use the collector's ephemeron pair layout.
The hot lookup and native window regression tests use
`@budget(max_heap_allocs: 0)` on prebuilt integer and string keys.

Whole-script timings on the 8-vCPU worker, Node v24.22.1, median of
seven fresh realms per key type (process startup excluded). Build 4,096
keys and insert them, then verify 262,144 successful Map.get or Set.has
lookups on those same keys. jsprobe also reads the small script file
inside its timed region. These are interpreter-level costs, **not** raw
table throughput. The engine is still substantially slower than Node.

Operation | Key | Blood ms | Node ms
---|---|---:|---:
Map | int | 115.05 | 9.17
Map | string | 124.45 | 10.15
Set | int | 135.23 | 8.55
Set | string | 118.53 | 8.58
