#!/bin/bash
# Single entry from a clean clone on a dedicated Ubuntu host. Never retry
# measured work. A failed gate leaves diagnostics but no completed archive.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH" TZ=UTC LC_ALL=C.UTF-8
case ${1:---final} in
  --rehearse) mode=rehearsal ;;
  --final) mode=candidate ;;
  *) echo 'usage: bench/final.sh [--rehearse]' >&2; exit 2 ;;
esac
test "$#" -le 1
[[ -z $(git status --porcelain) ]] || { echo 'Need a clean checkout' >&2; exit 2; }
rev=$(git rev-parse HEAD)
mkdir -p out
exec 9>out/bench.lock
flock -n 9 || { echo 'Another run holds out/bench.lock' >&2; exit 2; }
base="$PWD/out/$mode-${rev:0:12}-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir "$base"
phase=provision
echo "Results: $base"
trap 'rc=$?; if (( rc != 0 )); then echo "FAILED: $phase ($rc)" | tee "$base/FAILED" >&2; fi' EXIT
trap 'exit 130' INT TERM
unset CHROME BLOOD_BROWSER_TOKEN BB_RESULT_DIR BB_BIN
# shellcheck source=provision.sh
source bench/provision.sh
phase=setup
export BB_LAB="$PWD/out/final-lab-$(basename "$base")"
timeout 4500 bench/setup.sh
phase=tests
timeout 240 node --test bench/test.mjs tests/lab/score.test.mjs
timeout 240 sudo -n systemd-run --quiet --pipe --collect --wait --uid="$(id -u)" \
  --working-directory="$PWD" --setenv=PATH="$PATH" -p PrivateNetwork=yes -p RuntimeMaxSec=230 \
  "$(command -v node)" tests/smoke/smoke.mjs out/blood-browser --js
test "$(git rev-parse HEAD)" = "$rev"
test -z "$(git status --porcelain)"
sha256sum out/blood-browser >"$base/binary.sha256"
printf '%s\n' "$rev" >"$base/commit"
{ node --version; npm --version; blood --version; "$BLOOD_CC" --version; uname -smr; lscpu; } >"$base/host.txt"
# Never include the home directory, user profile, credentials or setup logs.
phase=qualification
BB_RESULT_DIR="$base/audit" timeout 1950 bench/run.sh --audit
node bench/accept.mjs audit "$base" "$rev"
phase=cdp-check
BB_RESULT_DIR="$base/cdp-check" timeout 500 bench/run.sh --check-cdp
phase=webdriver-check
BB_RESULT_DIR="$base/webdriver-check" timeout 500 bench/run.sh --check-webdriver
if [[ $mode == candidate ]]; then
  # The compiler, reference generation and the previous phase all affect
  # load averages. Wait *before* timing, never resample a slow result.
  phase=idle-before-full
  timeout 1200 node bench/accept.mjs idle
  phase=full
  BB_RESULT_DIR="$base/full" timeout 21700 bench/run.sh --full
  phase=idle-before-webdriver
  timeout 1200 node bench/accept.mjs idle
  phase=webdriver
  BB_RESULT_DIR="$base/webdriver" timeout 1950 bench/run.sh --webdriver
  phase=idle-before-fixed
  timeout 1200 node bench/accept.mjs idle
  phase=fixed
  timeout 660 sudo -n systemd-run --quiet --pipe --collect --wait --uid="$(id -u)" \
    --working-directory="$PWD" --setenv=PATH="$PATH" --setenv=TZ=UTC \
    -p PrivateNetwork=yes -p RuntimeMaxSec=620 -p TimeoutStopSec=3 \
    "$(command -v python3)" bench/fixed/run.py --prepared out/blood-browser --out "$base/fixed.jsonl"
  python3 bench/fixed/report.py "$base/fixed.jsonl" >"$base/fixed.md"
  phase=acceptance
  node bench/accept.mjs candidate "$base" "$rev"
fi
phase=archive
test "$(git rev-parse HEAD)" = "$rev"
test -z "$(git status --porcelain)"
sha256sum -c "$base/binary.sha256"
(
  cd "$base"
  find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
  sha256sum --quiet -c SHA256SUMS
)
timeout 300 tar -C "$PWD/out" -czf "$base.tar.gz.part" "$(basename "$base")"
mv "$base.tar.gz.part" "$base.tar.gz"
echo "Complete $mode (provisional until reviewed): $base.tar.gz"
