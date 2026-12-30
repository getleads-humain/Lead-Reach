#!/bin/sh
# Build a browser that collects garbage far too often and poisons what it frees, so that a value the
# collector wasn't told about turns into a trap or a wrong answer at once. In a copy: nothing of this
# is in the program. Then fuzz it: run.py BIN --targets api,program,script,canvas
set -e
[ $# = 1 ] || { echo "usage: stress.sh OUTPUT" >&2; exit 2; }
copy=${STRESS_DIR:-/tmp/blood-stress}
mkdir -p "$copy"
rsync -a --delete --exclude .git --exclude out --exclude .blood "$(dirname "$0")/../../" "$copy/"
cd "$copy"
python3 - <<'P'
def patch(p, a, b):
    s = open(p).read()
    assert a in s, a
    open(p, 'w').write(s.replace(a, b, 1))

# Every 13th loop turn, call or job at which a collection may run has one, however little was allocated.
# (tests/test262/stress.sh takes every one, too slow for whole pages.)
patch('pkg/engine/js/runtime.blood', 'pub gc_stress: bool = false', 'pub gc_stress: bool = true')
patch('pkg/engine/js/heap.blood', 'if (rt.gc_due || rt.gc_stress) && rt.no_gc == 0 { rt.collect() }',
      'rt.gc_min += 1; if rt.gc_min % 13 == 0 && rt.no_gc == 0 { rt.collect() }')
start = 'pub fn Runtime.retire(mut rt: Runtime, from: u32, to: u32) {\n    if to <= from { return }\n'
patch('pkg/engine/js/heap.blood', start, start + '    for i in from..to { rt.heap[i] = 0xDEAD_BEEF_DEAD_BEEF }\n')
P
# Keep function names for sampled stacks without emitting all source-line
# tables. The latter can exhaust a 16 GiB build VM before the tests start.
if [ "${STRESS_LINES:-0}" = 1 ]; then
    exec blood build pkg/app --release --symbols -o "$1"
fi
export BLOOD_KEEP_SYMS=1
exec blood build pkg/app --release -o "$1"
