#!/bin/sh
# Recheck on every publishing job, including "Re-run failed jobs" after a newer release.
set -eu
tag=v${1:?expected a version}
latest=$(gh release view -R "$GITHUB_REPOSITORY" --json tagName --jq .tagName)
test "$latest" = "$tag" || { echo "Expected $tag, latest is $latest" >&2; exit 1; }
commit=$(gh api "repos/$GITHUB_REPOSITORY/commits/$tag" --jq .sha)
test "$commit" = "$GITHUB_SHA" || { echo "$tag belongs to a different commit" >&2; exit 1; }
