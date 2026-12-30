#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
d=out/wasm
mkdir -p "$d"
timeout 120 npm install --prefix "$d" --ignore-scripts --no-audit --no-fund sql.js@1.13.0 esbuild-wasm@0.25.0 @jsquash/png@3.1.1
wat2wasm tests/wasm/kernels.wat -o "$d/kernels.wasm"
printf '%s\n' "$d/kernels.wasm" "$d/node_modules/sql.js/dist/sql-wasm.wasm" "$d/node_modules/@jsquash/png/codec/pkg/squoosh_png_bg.wasm" "$d/node_modules/esbuild-wasm/esbuild.wasm" tests/wasm/bench.js >"$d/files"
echo Blood
timeout 30 out/wasmprobe "$d/files"
node -v
for flag in --liftoff-only --wasm-jitless; do
    echo "$flag"
    timeout 30 node "$flag" -e '
      const fs=require("fs");
      globalThis.__clock=()=>performance.now();
      globalThis.__bin=fs.readFileSync("out/wasm/files","utf8").trim().split("\n").slice(0,4).map(p=>fs.readFileSync(p));
      require("./tests/wasm/bench.js");
      console.log(JSON.stringify(__report));'
done
