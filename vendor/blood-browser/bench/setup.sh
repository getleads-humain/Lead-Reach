#!/bin/bash
# Provision outside the offline measurements. Download tools only into the user cache.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
mkdir -p out "$HOME/.cache/bb-bench"
(
  cd "$HOME/.cache/bb-bench"
  zip=chrome-headless-shell-linux64.zip
  test -s "$zip" || curl -fSL --max-time 300 -o "$zip" \
    "https://storage.googleapis.com/chrome-for-testing-public/151.0.7922.108/linux64/$zip"
  echo "4b1fcf40e81938086d4d24e2c0339192abc432ef086f02c6956a98a2ce29bc82  $zip" | sha256sum -c -
  unzip -qo "$zip"
  if [[ ${1:-} != --speed ]]; then
  zip=chromedriver-linux64.zip
  test -s "$zip" || curl -fSL --max-time 300 -o "$zip" \
    "https://storage.googleapis.com/chrome-for-testing-public/151.0.7922.108/linux64/$zip"
  echo "054f8320330a71e9e261e09a740fd6b8e472caaf7fe8849c5a51159997b838bb  $zip" | sha256sum -c -
  unzip -qo "$zip"
  fi
  timeout 120 npm install --prefix . --ignore-scripts --no-fund --no-audit turndown@7.2.0 commonmark@0.31.2
  echo "4d124568b8d4490df72fea8aa0f9a144c5b581b0de0eb63d3a996104b2797edc  node_modules/commonmark/dist/commonmark.js" | sha256sum -c -
  echo "ae3605eb07ab920a2d181008ace692ec560fa6cd67d2e291f77cbc5c4322cd38  node_modules/turndown/dist/turndown.js" | sha256sum -c -
)
timeout 300 tests/lab/setup.sh
if [[ ${1:-} != --speed ]]; then
  timeout 1200 tests/run apps
  timeout 60 node tests/corpus/generate.mjs
fi
# As users build it: the installer's recipe, which also puts often used functions together (tools/order).
# A cold store with the cold recipe takes minutes where an incremental one took half an hour.
rm -rf .blood/store-main
BLOOD_QUERY_V2_COLD=1 timeout 2400 ./install.sh build --prefix "$PWD/out/toolchain-build"
install -m755 out/toolchain-build/bin/blood-browser out/blood-browser
