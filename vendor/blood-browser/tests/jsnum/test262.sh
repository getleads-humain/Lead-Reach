#!/bin/bash
# Run the pinned driver without excluding shared memory tests. This is a
# stricter selection than run.py's defaults, not support for worker agents.
set -eu
cd "$(dirname "$0")/../.."
exec python3 -c '
import sys
sys.path.insert(0, "tests/test262")
import run
run.SKIP.difference_update({"Atomics", "Atomics.waitAsync", "SharedArrayBuffer"})
sys.exit(run.main())
' built-ins/{Number,Math,BigInt,Date,JSON,String,Symbol,ArrayBuffer,SharedArrayBuffer,TypedArray,TypedArrayConstructors,Uint8Array,DataView,Atomics,parseInt,parseFloat,isNaN,isFinite} \
  --report out/jsnum-expanded.json "$@"
