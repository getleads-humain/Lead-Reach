#!/bin/sh
# Build the app with an isolated renderer double, not a feature flag in the shipped engine.
set -eu
cd "$(dirname "$0")/../.."
out=$(realpath "${1:?output path required}")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -R workspace.blood package.lock pkg "$work/"
mkdir "$work/tests"
cp -R tests/net "$work/tests/"
cp tests/service/renderer.blood "$work/pkg/app/render.blood"
cd "$work"
timeout 120 blood pkg fetch
timeout 300 blood build app.main -o "$out"
