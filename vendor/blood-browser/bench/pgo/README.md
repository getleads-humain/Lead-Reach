# The fastest release build

    bench/pgo/build.sh OUT              # two builds, one after the other; writes OUT and OUT.profdata
    bench/pgo/build.sh OUT PROFILE      # only the second build, with an earlier profile

ThinLTO lets small functions of one package be inlined in another. Blood
0.0.21 emits real calls for them otherwise, even with `@inline(always)`:
1,162 call sites of eight one-line accessors in the plain release build,
12 of them in the interpreter's dispatch loop. The profile then says which
paths are hot. `train.mjs` collects it on public material only: 500 pages of
the generated corpus, React, Vue, jQuery and lodash mounted under a generated
stylesheet of 3,000 rules with forced reads, `tests/bench/rows.html`, and the
JavaScript kernels. It fails when one of its own pages reports an error. No
recordings take part.

An old profile stays useful: functions are matched by name, and those that
changed since are compiled without it (Blood prints how many). Make a new one
after large changes, or when that list has hot functions. The profile has to
be collected with ThinLTO too: one from a plain instrumented build was
rejected for the hottest functions and brought nothing.

Measured at b5835864 against main 1ba69338, user-mode hardware counters:

| | instructions | cycles |
|---|---:|---:|
| 25 JavaScript kernels in the browser, geometric mean, code alone | 0.86 | 0.88 |
| the same, with this build (measured one commit earlier) | 0.80 | 0.70 |
| 22 script-heavy recorded pages, sum of medians, code alone | 1.01 | 0.93 |
| the same, with this build (runs of 2) | 0.98 | 0.87 to 0.93 |

The machine must not run anything else meanwhile: the peak is 13 to 14 GB, so
never two builds at once on 16 GB. Plain builds take 2 to 4 minutes on an idle
eight-core VM, these 4 to 7 each. They are for releases and speed
measurements. Use the plain build to develop, and compare two builds only when
both were made the same way.
