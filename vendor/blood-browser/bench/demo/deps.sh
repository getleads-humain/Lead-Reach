#!/bin/bash
# Fetches the public demo: the crawl site, the crawler and the Puppeteer script.
set -euo pipefail
cache=$HOME/.cache/bb-bench
mkdir -p "$cache"
cd "$cache"
demo=eabe73fa9cf795cf48d8faaacc849489fd5bbe6e
site=2236c4023dea4a00de0951822e9bf21adf672de1
dir="$cache/demo-$demo-$site"
if [[ ! -f $dir/READY ]]; then
  tmp=$(mktemp -d "$cache/.demo.XXXXXXXX")
  trap 'rm -rf "$tmp"' EXIT
  cd "$tmp"
  git init -q
  for commit in "$demo" "$site";do
    timeout 110 git -c credential.helper= fetch -q --depth=1 https://github.com/lightpanda-io/demo.git "$commit"
    test "$(git rev-parse FETCH_HEAD)" = "$commit"
  done
  git checkout -q --detach "$demo"
  # At demo HEAD the site has grown to 939 URLs. Use the actual 933-URL
  # graph, not --limit 933 (which depends on Go map iteration order).
  rm -rf public/amiibo
  git archive "$site" public/amiibo | tar -xf -
  timeout 130 npm ci --no-fund --no-audit --ignore-scripts
  export GOTOOLCHAIN=auto
  (cd chromedp && timeout 400 go build -mod=readonly -o ../crawler-bin crawler/main.go)
  (cd runner && timeout 150 go build -mod=readonly -o ../serve-bin main.go)
  touch READY
  mv "$tmp" "$dir"
  trap - EXIT
fi
printf '%s\n' "$demo" "$site" >"$dir/revisions"
printf '%s\n' "$dir" >"$cache/demo-root"
