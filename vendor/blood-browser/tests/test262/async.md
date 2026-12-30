# Generators, async execution and modules

Pinned test262 `3bdf15a6e251c469fea90cc613486b84272785a7`, Linux, 8 vCPU.
Variants count separately. This selection includes AsyncFromSyncIteratorPrototype
in addition to the generator and async function built-ins.

```bash
export PATH="$HOME/.blood/bin:$PATH"
time timeout 400 python3 tests/test262/run.py --report out/async.json \
  language/{import,module-code,expressions/{generators,dynamic-import,async-arrow-function,async-generator,async-function,import.meta,await,yield},statements/{generators,await-using,async-generator,using,async-function,for-await-of}} \
  built-ins/{GeneratorFunction,GeneratorPrototype,AsyncFunction,AsyncGeneratorFunction,AsyncGeneratorPrototype,AsyncIteratorPrototype,AsyncFromSyncIteratorPrototype}
```

| Variants passed/run | Before (4b00e05) | After (482413d) |
|---|---:|---:|
| language/import | 4/4 | 16/26 |
| language/module-code | 166/170 | 591/599 |
| language/expressions/generators | 180/554 | 552/554 |
| language/expressions/dynamic-import | 379/1134 | 1165/1167 |
| language/expressions/async-arrow-function | 70/118 | 118/118 |
| language/expressions/async-generator | 360/1228 | 1226/1228 |
| language/expressions/async-function | 85/177 | 177/177 |
| language/expressions/import.meta | 21/21 | 27/27 |
| language/expressions/await | 14/44 | 44/44 |
| language/expressions/yield | 6/123 | 123/123 |
| language/statements/generators | 166/518 | 518/518 |
| language/statements/await-using | 59/186 | 192/192 |
| language/statements/async-generator | 162/598 | 598/598 |
| language/statements/using | 98/152 | 156/156 |
| language/statements/async-function | 63/141 | 141/141 |
| language/statements/for-await-of | 180/2431 | 2431/2431 |
| built-ins/GeneratorFunction | 8/46 | 42/46 |
| built-ins/GeneratorPrototype | 12/122 | 122/122 |
| built-ins/AsyncFunction | 10/36 | 34/36 |
| built-ins/AsyncGeneratorFunction | 6/46 | 42/46 |
| built-ins/AsyncGeneratorPrototype | 0/96 | 96/96 |
| built-ins/AsyncIteratorPrototype | 0/26 | 26/26 |
| built-ins/AsyncFromSyncIteratorPrototype | 0/76 | 76/76 |
| Total | 2049/8047 | 8513/8547 |

Warm builds: 1.898 s before, 1.658 s after; the last rebuild and run took
41.728 s. The command exits 1 because failures remain. Other engine work
merged during this interval, notably argument mapping, inferred names,
Promise combinators and the shared async iterator adapter.

The original runner skipped module execution. On just the original 8,047
variants the result went from 2,049 (25.46%) to 8,031 (99.80%). Of the 500
newly enabled module variants, 482 passed. Overall: 99.60%, including
254/254 in module-code/top-level-await and 38/38 in module-code/namespace.
The remaining 847 skips are import-defer and source-phase-imports.
The harness now preserves an earlier async failure even if another reaction
reports success. Rechecking the baseline with that fix gave the same counts.

Remaining failures:

- 14 cross-realm variants require `$262.createRealm`.
- 12 text/bytes module variants. Only JavaScript and JSON are implemented.
- 8 import-attribute resolution variants: rejecting unsupported attributes
  with TypeError precedes an expected linking SyntaxError.

## Suspension cost

The compiler records the live register prefix at each pause. The captured
list also stores handlers relative to the register base. It is GC-traced and
reused on resumption. A primitive await queues the continuation directly,
without a promise wrapper, callback closures or a child promise.

A release smoke measurement at 482413d, including realm startup and parsing:
17.334 ms median across seven cases of 100,000 primitive awaits. This is
not a comparison to other engines. Run after the command above:

```bash
d=$(mktemp -d)
cat > "$d/await.js" <<'JS'
let sum = 0;
async function load(n) {
  for (let i=0;i<n;i++) sum += await 1;
  return sum;
}
load(100000).then(n => print(n===100000 ? 'Test262:AsyncTestComplete' : 'error'));
JS
for i in {1..7}; do printf '%s\tsloppy\t\t\tasync\n' "$d/await.js"; done > "$d/cases"
timeout 12 out/jsprobe "$d/cases"  # nanoseconds, then status
```
