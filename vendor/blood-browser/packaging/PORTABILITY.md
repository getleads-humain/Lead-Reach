# Portability checks

A build target is not a test result. In particular, emitting Darwin LLVM IR
on Linux says nothing about the SDK link, Keychain, or running on a Mac.
Use the **Portable** workflow for those. It only runs by hand or on a
`portable-*` tag, on a native Mac and a native Arm Linux machine.

## Host boundary audit

- **Workers.** Linux starts the same inode via `/proc/self/exe`, uses
  `prctl` for parent death and no-new-privileges, and multiplies
  `/proc/PID/statm` resident pages by `getpagesize()`, not a fixed 4096.
  macOS resolves the executable through Blood's `Process.self_path`;
  restart services after an update. Read resident bytes directly with
  [PROC_PIDTASKINFO](https://github.com/apple-oss-distributions/xnu/blob/main/bsd/sys/proc_info.h).
  On both systems, the supervisor samples each busy worker, checks again
  on completion, kills over-budget children and recycles them. Both disable
  core dumps. Darwin lacks the Linux parent-death and no-new-privileges
  calls; EOF ends a worker between jobs, not necessarily mid-script.
  Linux's data limit is an additional backstop, not emulated on Darwin.
- **Descriptors.** `std.os.unix_pair` sets close-on-exec on both ends;
  `ProcSys` file actions duplicate the worker endpoint to descriptor zero.
  No Linux spawn attribute flags. Raw socket calls use Darwin's
  [MSG_DONTWAIT and MSG_NOSIGNAL](https://github.com/apple-oss-distributions/xnu/blob/main/bsd/sys/socket.h)
  on Apple targets. Blood's Poll, Signals and Waker own epoll/kqueue
  and wakeups. No direct eventfd, memfd or cgroup dependency in the
  program. The systemd unit, isolated benchmark (including PSS and
  cgroup accounting), Linux fixture preparation and procfs-based test
  controllers are Linux tooling, not installed or run by the browser.
- **Host data.** `netio` discovers fonts, reads the index under
  `~/Library/Caches/blood-browser` on macOS or `~/.cache/blood-browser`
  on Linux (XDG_CACHE_HOME overrides both), and uses Blood's
  `TrustStore.system` for Keychain trust settings or Linux CA bundles.
  DNS reads the Unix hosts and resolver files; it does not implement
  Apple's scoped VPN resolvers or Bonjour. Locale is deterministic
  (en-US and UTC by default), not sampled from LANG, Apple preferences
  or libc. Explicit time zone IDs use the Unix zoneinfo tree via I/O.
  No page gets file or environment capabilities. The desktop user agent
  follows frozen compatibility strings, not the physical CPU.
- **Fonts.** On macOS scan `/System/Library/Fonts` (including Supplemental),
  `/Library/Fonts` and `~/Library/Fonts`. TTC offsets are file-relative;
  a data-fork suitcase's sfnt offsets are resource-relative. Prefer
  Helvetica, Times, Courier, SF system faces and Apple Color Emoji.
  This is font-file matching, not CoreText. PNG sbix strikes and dupe
  references are supported; no promise of native hinting, Apple-specific
  shaping or pixel identity with Chrome.

## Reproduction

Run `packaging/test-install.sh IMAGE` from the clone on a Docker host.
It streams a git archive into an empty container and tests the installer
against a fresh clone of a local remote. No repo credentials are shared.
Use `ubuntu:22.04`, `ubuntu:24.04`, `debian:12`, or `fedora:latest`.

On Ubuntu x86-64 with `qemu-user gcc-aarch64-linux-gnu` installed:

```sh
blood check
blood build app.main --target linux-arm64 --dev -o /tmp/bb-arm
cat >/tmp/qbb <<'SH'
#!/bin/sh
export QEMU_LD_PREFIX=/usr/aarch64-linux-gnu
exec qemu-aarch64 /tmp/bb-arm "$@"
SH
chmod +x /tmp/qbb
/tmp/qbb doctor
/tmp/qbb text -j 2 data:text/html,first data:text/html,second
node tests/smoke/smoke.mjs /tmp/qbb --js
blood build app.main --target macos-arm64 --emit ir -o /tmp/portable-mac
```

Blood 0.0.21 rejects `blood check --target`. The builds above exercise
target selection and lowering. A Darwin SDK and Apple hardware are still
needed for a linked native test. ARM worker re-exec under QEMU also needs
the distribution's binfmt registration.

## Observed results

These are runs, not a support guarantee. Both native machines ran the pinned
install, `blood check`, `blood test --all-reaching`, the smoke suite with
JavaScript, `doctor`, a two-worker batch and `packaging/font-smoke.mjs`, on
24 December 2026 with Blood 0.0.21:

| Native runner | Install | Unit tests | JS smoke | Colored pixels, canvas / DOM |
|---|---:|---:|---:|---:|
| macos-15, arm64 | 258.98 s | 890/890, 620.47 s | 36/36, 1.35 s | 513 / 513 |
| ubuntu-24.04-arm, aarch64 | 344.16 s | 890/890, 260.66 s | 36/36, 3.05 s | 3 / 2 |

`font-smoke.mjs` renders text twice, on a canvas and in the document, from
both a cold and a warm cache. On macOS it checks for colored pixels from the
machine's emoji font. On Linux it wraps the repository's tiny sbix fixture in
a data-fork suitcase (no Apple font is redistributed). Use a screenshot, not a
text-only extraction or eval job: only visual jobs start system font
discovery.

`packaging/test-install.sh IMAGE` built from source and passed in clean
containers of ubuntu:22.04, ubuntu:24.04, debian:12 and fedora:latest (45):
preflight, pinned install under a prefix containing a space, doctor, text,
PNG, two-worker batch, update from a local remote and uninstall.

## Older glibc: linking against 2.28

Until 0.1.1 the Linux program was linked against the build machine's glibc (Ubuntu 24.04, 2.39) and needed
2.38: `fmod` and `fmodf` took new symbol versions in 2.38, threads and `dlopen` moved into libc in 2.34, and
packed relative relocations (`DT_RELR`) need the loader of 2.36. Nothing in the program needs those versions;
they are just what the newest headers and libraries pick.

Now the Linux programs link against a glibc 2.28 sysroot from Debian 10's packages, checked against pinned
SHA-256s: `packaging/glibc/sysroot.sh x64|arm64 DIR`. `packaging/glibc/clang` hands only the link step the
sysroot, adds `-lpthread -ldl` (as needed) and turns `DT_RELR` off. Compiling is unchanged: Blood emits LLVM IR
and Clang compiles it with no C headers, so the machine code is the same; the string and memory functions still
come from the system's own glibc at run time. A static build was not needed. In CI:

```sh
export BLOOD_SYSROOT=$(packaging/glibc/sysroot.sh x64 "$RUNNER_TEMP/sysroot") BLOOD_CC=$PWD/packaging/glibc/clang
./install.sh build --prefix "$RUNNER_TEMP/stage"     # install.sh puts tools/order/clang in front, as before
```

The newest symbol version the program then needs is `GLIBC_2.27` on both architectures, and it runs on
**glibc 2.28 or later**: Ubuntu 20.04, Debian 10, RHEL/Rocky/Alma 8, Amazon Linux 2023 and newer. Amazon Linux 2
and CentOS 7 (2.26, 2.17) remain out; the installer and the npm launcher say so in one line.

The cost is the relocation table: 18,418 pointers as plain RELA entries take 442 KB instead of 9.6 KB, so the
file grows from 26.43 MB to 26.86 MB and every process maps about 0.4 to 0.9 MB more (peak RSS below). The
x86-64 release build was otherwise reproducible: built here from this checkout, it was bit-identical to the
released 0.1.1 (SHA-256 `36549fd0…`).

### Systems run (x86-64, December 25)

`packaging/glibc/systems.sh PROGRAM` on stock images, with only `ca-certificates` and a DejaVu font package
added (what `doctor` asks for): `doctor`, `html example.com`, `screenshot example.com`, an MCP session over
stdio (initialize, goto, tree) and `serve --cdp` with a DevTools client loading example.com. All five passed on:

| Image | glibc |
|---|---|
| debian:10 | 2.28 |
| redhat/ubi8 | 2.28 |
| ubuntu:20.04 | 2.31 |
| debian:11 | 2.31 |
| amazonlinux:2023 | 2.34 |
| redhat/ubi9 | 2.34 |
| ubuntu:22.04 | 2.35 |
| debian:12 | 2.36 |
| ubuntu:24.04 | 2.39 |
| fedora:latest (45) | 2.44 |

(Debian 11's security pool has left the mirrors, so the script drops it before installing the CA store; the
first run failed there for that reason only.) The released 0.1.1 program fails on ubuntu:22.04 with
``version `GLIBC_2.38' not found`` and ``version `GLIBC_ABI_DT_RELR' not found``.

### Speed against the released program

`node packaging/glibc/compare.mjs RELEASED NEW` runs both in turns on local pages (16 cores, Ubuntu 24.04 host,
medians of 10 to 200 runs each; a shared cloud machine, so a few percent either way is noise):

| Case | 0.1.1 release | glibc 2.28 link | B/A | Peak RSS A → B |
|---|---:|---:|---:|---:|
| `version` (start-up) | 2.9 ms | 2.9 ms | 1.01 | 5.1 → 5.5 MB |
| `text --html` | 5.1 ms | 5.1 ms | 0.99 | 13.0 → 13.5 MB |
| `html`, small local page | 5.4 ms | 5.3 ms | 0.98 | 11.9 → 12.5 MB |
| `html`, 4,000-row table | 19.0 ms | 18.9 ms | 0.99 | 20.0 → 20.5 MB |
| `html`, 20,000 nodes made by script | 254.7 ms | 259.3 ms | 1.02 | 47.7 → 48.3 MB |
| `screenshot --full-page` of the table | 1,049 ms | 1,120 ms | 1.07 | 106.6 → 107.6 MB |
| `markdown -j 4`, 16 pages (workers) | 138.1 ms | 136.1 ms | 0.99 | 34.1 → 35.2 MB |
| `eval`, 3·10⁷-step JS loop | 1,958 ms | 2,378 ms | 1.21 | 17.9 → 18.8 MB |

The two outliers did not repeat. In the run before, the same cases came out 0.97 and 0.89. Pinned to one core
(`taskset -c 7`, 12 runs each, user time), the JS loop took a median of 1.37 s for the release and 1.31 s for
the new link. libm's `fmod`, the one function whose version changed in a way that could matter, is never
called by JavaScript's `%` (checked with an `LD_PRELOAD` counter). Expect the same speed and 0.4 to 1 MB more
resident memory per process.
