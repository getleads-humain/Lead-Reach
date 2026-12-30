#!/bin/sh
set -eu
# Last commit before the tree construction tests moved to WPT.
rev=9329e64694e7835d0dcff9811e22856ef6ad16f9
cd "$(dirname "$0")"
dir=../../third_party/checkouts/html5lib-tests
if [ ! -d "$dir/.git" ]; then git init -q "$dir"; fi
if ! git -C "$dir" cat-file -e "$rev^{commit}" 2>/dev/null; then
    timeout 90 git -C "$dir" fetch --quiet --depth=1 https://github.com/html5lib/html5lib-tests.git "$rev"
fi
git -C "$dir" checkout -q --detach "$rev"
