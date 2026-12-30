# JS numeric and data built-ins

Run from the checkout root with Blood 0.0.21 and Node 24. The engine is Blood only.
Node generates the reference answers; it is not linked or invoked by the engine.

## Pure algorithms

```sh
tests/jsnum/run.sh 300000 1729
for z in America/New_York Europe/Berlin Asia/Kolkata Australia/Sydney Pacific/Apia; do
  JSNUM_TZ=$z tests/jsnum/run.sh --shard zone 50000 42000
done
tests/jsnum/run.sh 1 1 bench
```

The first command builds the release driver and runs seven groups (num, parse, math,
big, date, zone, json). Run the zone shards after that build; the next full run
replaces `out/jsnum`. A failing shard leaves inputs, answers and a diff there.
Comparisons use exact strings and double bit patterns, including signed zero,
canonicalizing NaNs. When Node lacks Math.sumPrecise the generator sums integer
multiples of 2^-1074 with BigInt and rounds once.

Measured on the worker with Node v24.22.1: **2,100,000/2,100,000** matched
in 9.96 s and **250,000/250,000** additional non-UTC zone cases matched. Release
microbenchmarks: 8.1 ns per small integer print, 3.1 ns per short integer parse,
30.3 ns per 256-bit multiply, 2.44 µs per 4096-bit multiply. These are isolated
operations, not interpreter timings.

## Native APIs and test262

```sh
blood check
blood test pkg/engine
tests/jsnum/test262.sh
```

The last command uses the pinned test262 runner and additionally enables
SharedArrayBuffer, Atomics and Atomics.waitAsync. It exits nonzero for failures.
The JSON report is `out/jsnum-expanded.json`; strict and sloppy modes count
separately. At `3ed70bf`, engine tests passed **162/162**. test262 passed
**12,571/13,029 (96.48%)** in 30.63 s including a release build, with 16 Temporal
variants skipped. The counts include harness failures.

| Directory under built-ins | Passed / executed |
|---|---:|
| Number | 678 / 680 |
| Math | 654 / 654 |
| BigInt | 152 / 154 |
| Date | 1206 / 1212 |
| JSON | 328 / 332 |
| String | 2417 / 2473 |
| Symbol | 156 / 192 |
| ArrayBuffer | 442 / 444 |
| SharedArrayBuffer | 208 / 210 |
| TypedArray | 2852 / 2890 |
| TypedArrayConstructors | 1406 / 1454 |
| Uint8Array | 140 / 140 |
| DataView | 1116 / 1120 |
| Atomics | 538 / 796 |
| parseFloat, parseInt, isFinite, isNaN | 278 / 278 |

The biggest gaps are the test host's missing agent API (224 harness failures)
and cross-realm cases (110 variants with realm in the path). The selection also
includes String's RegExp methods and locale methods, developed separately.

## Integration and limits

- `install_jsnum` installs the constructors before the Intl, RegExp and iterator
  installers. The latter extend the prototypes; do not install jsnum a second time.
- Set `rt.date_zone` from `js.date.Zone.parse(name, bytes)` before running scripts.
  UTC is the default. The engine cannot read files. Even declaring Blood's time
  package would require a filesystem grant, so the pure reader handles TZif
  transitions and recurring POSIX rules itself. Leap-second files are not JS time.
  Long display names cover common zones; other names fall back to the identifier.
  Loose Date.parse covers browser-style numeric, named-month, RFC and local forms,
  not every V8 extension.
- Shared stores and Atomics are single-agent. Waiting cannot block a browser page;
  pending waitAsync timeouts are checked on notification, not by a timer thread.
  Structured cloning handles JS data graphs, views and buffer transfers, not host
  objects or MessagePorts. DataCloneError is represented by a named JS error.
- TextDecoder streams UTF-8 and UTF-16. Legacy labels use the HTML decoder per
  call; legacy multibyte state across chunks and fatal errors are not exact.
- BigInts cap magnitudes at 2^24 bits; buffers respect the runtime heap budget.
  JSON scanning and parsing use explicit stacks. Reviver, stringify and clone
  traversal share the native depth limit.
