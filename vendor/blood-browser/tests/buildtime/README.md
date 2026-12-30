# Cold release measurement

From the repository root with the pinned Blood and dependencies already installed
(`blood pkg fetch`). Give each build a fresh output directory **outside** the
checkout; none of these commands deletes another build's caches. No symbols or
change in optimization level unless requested.

```sh
timeout 1300 python3 -B tests/buildtime/cold.py /tmp/bb-normal
timeout 1300 python3 -B tests/buildtime/cold.py /tmp/bb-once --disposable
BLOOD_THREADS=4 timeout 1300 taskset -c 0-3 python3 -B tests/buildtime/cold.py /tmp/bb-four --disposable --jobs 4
```

- The compiler gets a new `--db` and `BLOOD_OBJ_CACHE`. This is a **cold compiler
  cache**, not a cold disk or network: package downloads, checkout and archive
  creation are excluded. Don't run other jobs when comparing times.
- `--disposable` sets `BLOOD_QUERY_V2_COLD=1` for this invocation. That bypasses
  reuse **and publication**, useful on a one-off checkout, inappropriate for
  warming a developer build. Compare against a genuinely empty cache, not a
  warm rebuild. Do not export it in your shell startup files.
- `report.json` contains elapsed and CPU seconds, binary bytes, and maximum RSS
  from getrusage (KiB on Linux). `trace.json` is the compiler's trace. The stage
  durations nest: do **not** add `lib_llvm` to `emit`. `compiler.log` includes the
  slowest in-process LLVM tiles when libLLVM is used. A tile's first symbol is
  not necessarily its most expensive function.
- `--jobs` sets the compiler worker count, not the CPU allocation. For a smaller
  machine simulation pin CPUs and cap the runtime pool too, as above. More
  workers than hardware threads does **not** simulate a larger VM.

## Stage investigation (Blood 0.0.21, Linux x86-64)

The first measurements, `a469ed9a`, were in separate clean worktrees with
new empty object directories (`BLOOD_OBJ_CACHE`), release defaults, no
debug symbols, packages installed. Trace command as above with the default
checkout DB. This VM has **eight** CPUs. The four-CPU row used the script
above with affinity 0–3 and both worker limits set to four.

| mode | CPU cap | elapsed s | CPU s | dispatch s | close s | emit incl LLVM s | LLVM s | peak MiB | bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| normal | 8 | 270.94 | 1334.87 | 111.46 | 33.96 | 114.94 | 61.26 | 10145 | 20457296 |
| disposable | 8 | 172.67 | 916.28 | 73.14 | 8.02 | 87.16 | 45.81 | 9780 | 20456792 |
| disposable | 4 | 179.51 | 631.47 | 73.40 | 3.60 | 98.73 | 73.24 | 9573 | 20456792 |

These are single observations on a shared VM, **not** a scaling curve.
A short tool probe overlapped each eight-CPU run. The two disposable
executables compared byte for byte equal. The normal build wrote about
1.5 GiB; the disposable run wrote about 80 MiB (GNU time filesystem outputs
in 512-byte blocks). The large win to rely on is skipping publication,
not a guaranteed wall-clock ratio. In particular do not disable caches
on an incremental developer loop.

### Are giant dispatchers holding up LLVM?

`blood profile app.main --static --release --limit 30` disassembled 278
objects, 26,059 functions, 14.1 MiB code. Largest by estimated code size:
derived Job JSON 78.1 KiB, Action JSON 57.4 KiB, web.gen.call_html 37.6 KiB,
app.bidi_page 32.6 KiB. js.dispatch was eleventh (22.7 KiB). The 278
objects are **not one per package**. In the eight-CPU disposable build
libLLVM reported 257 O3, 16 O1, four O0 and one cold tile, summed parse
11.25 s, passes 179.00 s, codegen 126.68 s. Its slowest tile took 7.07 s
and the four longest were standard library shards. The tile containing
Job JSON took 3.59 s. Source-size rank is a poor guide to build time.

Thread ticks from `/proc/PID/task/TID/stat` sampled at one-second
intervals found a mostly serial interval inside dispatch and a brief
one around close, not a minutes-long single LLVM pass on this VM.
The memory peak was **before** libLLVM: the normal run reached 4,944 MiB
after dispatch and 9,986 MiB after close, peaked preparing nominal labels
then dropped to 6,649 MiB before emit. In the compiler this is the
`cs.closed` path in `compiler/drive/qv2/artifacts.blood`, before
`release_for_emit`. The expanded program and the query state coexist.
An upstream place to investigate is shortening this overlap during
`prepare_close_predecoded`; simply cutting the backend job count cannot
bound this peak. No claim of meeting 6 GB or of measuring 16 physical CPUs.

### Rejected table experiment

Packed the same Thai and Southeast Asian dictionary words as little-endian
byte literals, loading each cell by index. The whole build varied enough
to look faster, but a separate two-CPU probe of the larger dictionary
didn't justify the change. Two reversed-order disposable builds of the
indexed lookup took 6.01 and 5.79 s for the original u32 arrays and 6.70
and 6.46 s for bytes. Reading all 321,295 entries in permuted order 120
times produced the same checksum but took 90/90 ms vs 116/126 ms. Kept
the typed tables. The large CLDR strings already use literal data.

## Installation

The installer selects a suitable Clang and exports `BLOOD_CC`. With
0.0.21 that selects **Clang children**, not the in-process LLVM backend.
Counting only the parent's CPU can be misleading. On `c6d85b25`,
`BLOOD_CC=/usr/bin/clang` with the normal cold probe above took
194.29 s (822.82 CPU s, 10,522 MiB peak, 20,918,624 bytes). The parent
slept for nearly the entire 89.68 s Clang span. Of 90 one-second samples
during that span, 89 had four compiler children and one had one.

For a real installation check, a fresh source tree at `a43041b3`, pinned
Blood, Ubuntu Clang 18.1.3, the same packages present, and no store:
`/usr/bin/time -v timeout 1320 ./install.sh build --prefix "/tmp/clean install"`.
166.39 s including dependency verification, 698.98 CPU s, 9,998 MiB peak,
20,922,848 bytes, 32 KiB of compiler store. Checked version, local text,
screenshot and uninstall. This is a smoke test, not a paired comparison:
the revisions differ. A clean install defaults to disposable mode on
Linux with eight or more available CPUs. Fewer or unknown CPUs, a
developer checkout with a local object store, an explicit `BLOOD_OBJ_CACHE`
or `BLOOD_QUERY_V2_COLD=0` keep reuse. The installer does not change how a
direct `blood build` behaves. `timeout 20 tests/buildtime/installer.sh`
checks these choices on Linux with a local compiler stub.

## Dispatcher and runtime gates

Compared `c6d85b25` to a worktree of that revision with only the generator
and generated HTML change from `08fbf8f1`. No simultaneous builds during
runtime measurements. The two large JSON methods above come from standard
derivation; replacing the wire format to change a small part of a single
tile would be disproportionate. Leave the hot interpreter loop alone.
The generated HTML native dispatch was over a 32 KiB instruction cache.
Now dispatchers above 512 arms use non-inlined groups of 256 IDs. A sparse
page and an unknown page keep full-ID checks. These are functions the
compiler can partition separately, **not** a request for nine LLVM units.

Build the probes with `blood build bench/js --release -o "$JS"` and
`blood build tests/stylespeed --release -o "$STYLE"` in each tree.
Use distinct paths, same compiler and flags, neither process building
in parallel with measurements. Inputs for the ten style checks are
offline local package documentation, not production recordings.
With the digest-checked bench/js fixtures already present:

```sh
python3 -B tests/stylespeed/corpus.py docs /usr/share/doc /tmp/pages --count 10
timeout 500 taskset -c 3 python3 -B bench/js/pairs.py "$JS0" "$JS1" -n 41
timeout 350 taskset -c 3 python3 -B tests/stylespeed/paired.py /tmp/pages "$STYLE0" "$STYLE1" 18
timeout 490 taskset -c 3 python3 -B tests/stylespeed/stages.py /tmp/pages "$STYLE0" "$STYLE1" --rounds 10 --verify
timeout 180 taskset -c 3 python3 -B tests/buildtime/bindings.py "$APP0" "$APP1" -n 43
```

With the default Linux libLLVM backend, normal baseline versus disposable
split build: all 32 JS completion checks agreed. Geometric mean of
per-case median paired speedups (old/new) was 0.9943, a 0.58% slowdown
in this run. Individual cases vary: DeltaBlue was 0.955. Style and
layout: 53.014 → 52.935 ms first pass, 37.884 → 37.934 ms repeated
(sum of the ten page medians); all ten verified equal for style,
geometry and PNG. Those two stylespeed executables were byte-identical.
The plain JS and style probes don't specifically stress web bindings:
on the two **app** builds with disposable mode, four property workloads
in bindings.py gave 1.0095× geomean speedup, same checksums.

Did not switch the installer's Clang backend: in a separate run changing
from explicit Clang 18 to libLLVM lost 2.8% on JS and 2.2% on repeated
style/layout (geometric means). Didn't lower the optimizer either:
libLLVM -O2 was close overall on JS (0.9973×) but lost more than 1%
on several kernels and the first style/layout sum went from 34.327 to
34.830 ms. Kept native release defaults (-O3, no LTO). ThinLTO on
the eight-worker split trial took 163.29 s and 10,266,228 KiB peak,
with a 55.96 s link and a 22,455,776-byte binary. LTO changes the
backend to external Clang and adds work at link, after the full-program
memory peak. These ratios are noisy estimates, not a bound on every page.

## Function names without line tables

For sampling a release or running the stress harness on Linux, when
function names suffice:

```sh
BLOOD_CC=/usr/bin/clang BLOOD_THREADS=8 BLOOD_KEEP_SYMS=1 \
  timeout 1300 taskset -c 0-7 python3 -B tests/buildtime/cold.py /tmp/bb-names --disposable --jobs 8
nm -S --size-sort --defined-only /tmp/bb-names/program
```

On the split trial that kept an ELF symbol table and **no** DWARF line
table. 179.1 s, 9.70 GiB peak, 25,472,504 bytes. The entire `.text`
section (`objcopy -O binary --only-section=.text`) compared equal to
the otherwise identical stripped release. The HTML dispatch entry is 75
bytes with nine non-inlined groups; the largest group is 11,600 bytes.
A real GC stress build using the new script completed in 159.25 s
(9.67 GiB peak), retained the JS dispatch symbol and passed a local
arithmetic evaluation. The names option doesn't replace `--symbols` for line attribution.

With full `--symbols`, eight workers, disposable mode and no Clang pin,
`BLOOD_QUERY_PROFILE=1` reported 10,479,366,144 resident bytes before
release of query state and 7,040,581,632 just after. While emitting, the
compiler then reached 14,671,724 KiB peak RSS, with 1.7 GiB of swap in
use and almost none free. Stopped the build before it could exhaust
the VM. No elapsed-to-completion figure for that run.

## Explicit Clang runs

On Linux with Clang 18.1.3, `BLOOD_CC=/usr/bin/clang`, release default
optimization and no LTO override. Same two source trees as for the
dispatcher above. The first eight-CPU control uses the installer's
automatic worker selection; the other runs use `BLOOD_THREADS=N`,
`taskset -c 0-(N-1)` and `--jobs N` on the probe. The split runs use
`--disposable` except the final normal-cache check; the controls use
normal empty caches. The row labelled
“unsplit, same settings” is the old source run immediately after the
repeat, with eight workers **and** disposable mode. Measurements include
the time and memory to publish caches on the control, not on the
candidate. Do not warm up these cold probes.

| run | elapsed s | CPU s | dispatch s | close s | emit incl clang s | clang s | peak MiB | bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 8 control | 194.29 | 822.82 | 65.55 | 6.35 | 118.67 | 89.68 | 10522 | 20918624 |
| 8 split | 102.39 | 617.06 | 40.36 | 2.52 | 56.20 | 40.16 | 9932 | 20923360 |
| 8 split, repeat | 109.03 | 654.17 | 49.79 | 2.99 | 52.71 | 34.41 | 9948 | 20923360 |
| 8 unsplit, same settings | 113.66 | 664.33 | 48.95 | 4.00 | 56.82 | 31.97 | 9968 | 20918688 |
| 4 control | 206.47 | 690.92 | 83.86 | 14.33 | 101.88 | 70.17 | 10264 | 20918624 |
| 4 split | 291.49 | 963.14 | 82.60 | 7.05 | 195.76 | 92.87 | 9852 | 20923360 |

The four-core disposable candidate was **slower** than its control
though still under six minutes. Most of the extra time in the first
pair came **before** launching Clang, in parallel IR generation (about
103 s vs 32 s). Both pairs of four/eight executables matched byte for
byte within a revision. Repeating on CPUs 0–3 in reverse order, using
the same two source trees and then running the split source with an
empty normal cache:

| 4 CPU repeat, in order | elapsed s | CPU s | dispatch s | close s | emit incl clang s | clang s | peak MiB | bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| split, disposable | 318.34 | 1070.69 | 145.72 | 25.61 | 137.23 | 79.06 | 9846 | 20923360 |
| control | 257.86 | 851.75 | 93.19 | 20.39 | 138.15 | 85.94 | 10279 | 20918624 |
| split, normal | 290.94 | 959.05 | 86.92 | 13.00 | 185.05 | 100.19 | 10321 | 20923232 |

On this repeat the cost moved to dispatch, not IR generation. The
normal-cache split recovered 27 s vs disposable but still trailed the
control by 33 s. There is no evidence for a four-core build speedup.
Keep normal caching on smaller hosts and leave explicit overrides alone.

Don't infer a 90-second win from splitting one function. For a worker
with room for eight compile jobs the measured command is:

```sh
BLOOD_CC=/usr/bin/clang BLOOD_THREADS=8 BLOOD_JOBS=8 BLOOD_QUERY_V2_COLD=1 \
    timeout 1200 blood build pkg/app --release -o /tmp/bb
```

The installer intentionally doesn't raise the system-wide worker cap.
In-process libLLVM with `MALLOC_ARENA_MAX=4` on the control still peaked
at 9.61 GiB, took 214.14 s (vs 187.49 s default arenas), and isn't used
as a workaround. Worker count and malloc tuning do not solve the
full-program peak.

With matching Clang builds of the two runtime probes and full app, using
the commands above with 63 JS pairs, 26 style pairs, 12 stage rounds and
51 binding pairs: 32/32 completions equal, JS geomean paired speedup
0.9998×, sums of per-case medians 154.019 → 154.997 ms (+0.64%). The GC
case was slower (0.951×); the aggregate gate is not a per-kernel
guarantee. The stylespeed binaries were byte-identical; 10/10 inputs
verified, first style and layout 40.421 → 38.622 ms and repeats
27.061 → 26.794 ms, all-stage sum 120.10 → 118.27 ms. Treat differences
for identical code as noise. HTML property loops had a 1.038× geometric
mean of paired speedups.

## Four available CPUs, fixed source (24 December)

The previous 258 → 291 comparison changed the generated HTML dispatcher.
For installer choices keep the **same** code on both sides: `c4dfb355`
(engine identical to `091e5991`, already split), Ubuntu Clang 18.1.3,
Blood 0.0.21, release, clean compiler caches. This is still affinity
on a shared eight-vCPU VM, not four dedicated physical cores. The
executable has grown since the earlier test; compare within this table.

```sh
out=$(mktemp -d)
cold4() {
  BLOOD_CC=/usr/bin/clang BLOOD_THREADS="$2" timeout 1300 taskset -c 0-3 \
    python3 -B tests/buildtime/cold.py "$out/$1" --jobs 4 ${3:+"$3"}
}
cold4 control 4
cold4 spare 3 --disposable
cold4 spare2 3 --disposable
cold4 control2 4
cold4 equal 4 --disposable
cold4 equal2 4 --disposable
```

| In order | elapsed s | CPU s | dispatch s | close s | emit incl clang s | clang s | peak MiB | bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| control | 315.43 | 969.16 | 166.13 | 26.56 | 116.56 | 74.23 | 11784 | 22225720 |
| spare | 341.28 | 932.81 | 166.03 | 16.99 | 149.72 | 87.69 | 11198 | 22225784 |
| spare2 | 301.39 | 815.69 | 155.53 | 11.13 | 128.45 | 76.7 | 11357 | 22225784 |
| control2 | 315.46 | 979.59 | 130.43 | 10.15 | 168.38 | 109.48 | 11691 | 22225720 |
| equal | 342.89 | 1081.15 | 171.47 | 14.79 | 145.46 | 89.14 | 11305 | 22225784 |
| equal2 | 330.15 | 1057.96 | 148.39 | 21.27 | 150.66 | 91.53 | 11490 | 22225784 |

Reducing the Blood pool to three while keeping four Clang jobs and
skipping publication reduced CPU but **did not win** on elapsed time:
mean 321.34 s vs 315.44 s. Both controls were byte-identical and so
were both three-thread builds. The similar control totals hide 35 s of
variation in Clang alone. No change to release optimization.

Keeping four threads but changing only cache policy (equal, equal2)
also lost both runs. These two executables matched the three-thread
builds byte for byte. The two normal-cache controls matched each other,
not the disposable binary.
