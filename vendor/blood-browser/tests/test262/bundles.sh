#!/bin/bash
# Load production browser distributions against the actual window bindings.
set -euo pipefail
cd "$(dirname "$0")/../.."
d=out/bundles
mkdir -p "$d"
if [ ! -x "$d/node_modules/.bin/esbuild" ]; then
    timeout 90 npm install --prefix "$d" --ignore-scripts --no-audit --no-fund \
        react@19.2.4 react-dom@19.2.4 jquery@3.7.1 vue@3.5.27 esbuild@0.25.12
fi
timeout 240 blood build jsprobe.main -o out/jsprobe
(
    cd "$d"
    printf 'import React from "react"; globalThis.React=React;' | node_modules/.bin/esbuild --bundle --minify --outfile=react.js
    printf '\n;React.createElement("span").type + ":" + React.version;\n' >>react.js
    printf 'import {createRoot} from "react-dom/client"; globalThis.createRoot=createRoot;' | node_modules/.bin/esbuild --bundle --minify --outfile=react-dom.js
    echo ';typeof createRoot;' >>react-dom.js
    cp node_modules/vue/dist/vue.global.prod.js vue.js
    printf '\n;Vue.version;\n' >>vue.js
    cp node_modules/jquery/dist/jquery.min.js jquery.js
    printf '\n;jQuery.fn.jquery;\n' >>jquery.js
)
declare -A expected=([react]=span:19.2.4 [react-dom]=function [vue]=3.5.27 [jquery]=3.7.1)
failed=0
for name in react react-dom vue jquery; do
    printf '%s\tweb\t\t\tsync\n' "$d/$name.js" >"$d/manifest"
    printf '%s: ' "$name"
    if ! timeout 8 out/jsprobe "$d/manifest" >"$d/$name.log" ||
       ! python3 -c 'import json,sys; n,msg=sys.stdin.readline().split("\t",1); assert json.loads(msg)=="result: "+json.dumps(sys.argv[1]); print(sys.argv[1],int(n)/1e6,"ms")' "${expected[$name]}" <"$d/$name.log"; then
        cat "$d/$name.log"
        failed=1
    fi
done
exit "$failed"
