# test262 handoff

Integrated run at `f9d09ec`: **98,001 / 103,970 (94.26%)**. No skips.
[Rates for all directories](../../docs/CONFORMANCE.md#test262--full-execution-2026-12-24).
Counts are failed variants, not unique files or bugs. Rows overlap. Ownership is
for investigation, not attribution. A missing dependency can fail an entire group.

| Owner | Directory or group | Failed | Next investigation |
|---|---|---:|---|
| intl + jsnum | intl402/Temporal | 3,824 | 3,508 unsupported calendars. The compact Temporal implementation stores ISO days, not calendar-specific fields. Agree a calendar conversion interface before adding calendar IDs. |
| jsnum | built-ins/Temporal | 316 | 8,940 passed. Duration 98 failures (including large field precision), ZonedDateTime 72, PlainYearMonth 38. Check validation order and calendar rounding at range boundaries. |
| jsnum + host | built-ins/Atomics | 238 | 224 missing agent API harness failures and 14 attempts to block the page agent. Needs real independent agents and a shared backing store, not a harness stub. |
| jsasync | built-ins/Promise | 178 | allKeyed 88, allSettledKeyed 86, try 4. Check async failure messages rather than just promise state. |
| intl | intl402/DateTimeFormat | 166 | 80 try ToNumber on Temporal. For a branded value use the internal day and nanosecond fields, not valueOf. See also 68 Locale and 34 DurationFormat failures. |
| jscore + jsasync | language/statements | 167 | class 81, for-of 48, with 9. Also 39 expression-class failures (26 elements, 13 decorators). |
| jsasync | language/import, expressions/dynamic-import, module-code | 105 + 71 + 11 | 94 unsupported phases in import. Check async Test262Error in dynamic import, import attributes in module-code. |
| jscore | language/expressions/assignment and compound-assignment | 42 + 35 | Also 18 global-code failures. Check assignment validation before evaluating the RHS. |
| jscore | annexB/language | 75 | eval-code 25, expressions 23, statements 17. |
| jsnum | annexB/built-ins/escape and unescape | 32 + 38 | Legacy UTF-16 escapes. See follow-up below. |
| jsperf | built-ins/String and built-ins/RegExp | 46 + 27 | Primitive custom RegExp method dispatch in String; 16 invalid escapes and 11 limits in RegExp. |
| intl + jsnum | built-ins/TypedArray | 41 | Inspect element toLocaleString dispatch and abrupt completion. Three limits. |
| jscore + jslib | staging/sm | 139 | class 21, Date 16, Function 16. Supervisor timeouts in both modes of class/derivedConstructorArrowEvalSuperCall.js and strict regress/regress-1507322-deep-weakmap.js. |
| jsnum | built-ins/ShadowRealm | 2 | Shared lexical declarations across evaluate calls. See follow-up below. |

The integrated run includes unrelated changes. Iterator (1,446),
Proxy (607), Array (6,139), Function (893), TypedArrayConstructors (1,454),
Date (1,228) and harness (236) passed every variant. There were no probe
process exits classified as failures.

## Targeted follow-up at `f9c8c76`

`python3 tests/test262/run.py --full annexB/built-ins/escape annexB/built-ins/unescape built-ins/ShadowRealm --report out/followup.json`
passed **194/194** in 19.81 s including build (32 escape, 38 unescape, 124
ShadowRealm). ShadowRealm now creates a fresh lexical scope per evaluation,
and module records and pending imports retain the requesting realm.
These results do not replace variants in the full-run total.

## Implementation notes

Temporal allocates its namespace and the Date conversion at startup. The
first namespace access installs the constructor and prototype tables in
the owning realm. Epoch nanoseconds stay exact as two integers (epoch day,
nanoseconds within day), with BigInt at the Instant boundary. Time zones
use the configured TZif data or the existing compact Intl transitions.
Historical and far-future offsets outside those tables, non-ISO calendars,
full locale formatting and some options and relative rounding remain open.

## Initial run at `3e07b04`

<details><summary>Original failure groups, before Temporal and the realm and module merges</summary>

| Owner | Directory or group | Failures | First investigation |
|---|---|---:|---|
| jsnum | built-ins/Temporal | 9,256 | Namespace absent. ZonedDateTime 1,812; PlainDateTime 1,558; PlainDate 1,312; Duration 1,092. |
| intl + jsnum | intl402/Temporal | 4,142 | 3,952 directly report missing Temporal. Recheck non-ISO calendars and regional formatting after the ISO core. |
| jsasync | language/expressions/dynamic-import | 1,001 | Import expression lowering and loader; also language/module-code 392 and language/import 117. |
| jslib | built-ins/Iterator | 426 | includes 80, windows 74, chunks 72, join 32, zip 70, zipKeyed 84. Recheck after the iterator branch merges. |
| jslib + test host | paths containing realm, excluding ShadowRealm | 423 | Check the new createRealm / evalScript implementation against same-realm error identity and cross-realm constructors. |
| jslib | global URI codecs and Annex B | 408 | decodeURI 108, decodeURIComponent 110, both encoders 60 each, escape 32, unescape 38. Implementation pushed separately by jslib. |
| jscore + jsasync | language/statements | 301 | Class 85, await-using 76, for-of 58, using 44. Also language/expressions/class 57. |
| jsnum + host | built-ins/Atomics | 238 | 224 harness failures: missing agent API. Page thread rejects blocking waits. |
| intl | intl402/DateTimeFormat and Locale | 182 + 70 | Separate missing Temporal inputs from calendar/options failures. |
| jsasync | built-ins/Promise | 180 | allKeyed 88, allSettledKeyed 86, try 4, realm 2. |
| jsnum | built-ins/ShadowRealm | 124 | Absent constructor; needs isolated evaluation, wrapped functions and importValue, not just another global. |
| jscore | annexB/language | 93 | Inspect legacy scope and statement behavior after host changes. |
| jslib | built-ins/Proxy, Array, Function | 74 + 32 + 26 | Recheck after realm hooks; missing functions dominate Proxy failures. |
| jsperf | built-ins/RegExp and String regexp dispatch | 40 + 46 | 16 invalid escapes in buffer-boundaries. Primitive custom match/replace/split hooks unexpectedly invoked in String tests. |
| jsnum + intl | built-ins/TypedArrayConstructors, TypedArray | 48 + 38 | Cross-realm and element toLocaleString dispatch. |
| jscore + jsnum | staging/sm | 303 | TypedArray 63, class 33, Date 22, Function 21; many depend on harness globals. |

</details>

To drill down: `python3 tests/test262/run.py --full built-ins/Iterator --report out/iterator.json`.
Each failure is [relative path, mode, first diagnostic, elapsed nanoseconds].
Use `tests/test262/full.sh out/new-run` for the whole suite, and compare
`combined.json` by (path, mode). The default run.py selection is narrower.
