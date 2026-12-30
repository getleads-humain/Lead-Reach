#!/bin/sh
# Builds the image from built programs: no compiler.
#
#   packaging/docker/build.sh [--x64 PROGRAM] [--arm64 PROGRAM] [-- DOCKER_BUILDX_ARGS ...]
#
# With one program it builds that platform and loads it into Docker as blood-browser:test (or the -t you pass).
# With both it builds linux/amd64 and linux/arm64 together; add --push -t ghcr.io/context-dot-dev/blood-browser:TAG
# to publish (only at launch), or nothing to keep it in the build cache. A program may be gzipped.
set -eu
here=$(cd "$(dirname "$0")/../.." && pwd)
x64= arm64=
while test $# -gt 0; do
    case $1 in
        --x64) x64=$2; shift 2 ;;
        --arm64) arm64=$2; shift 2 ;;
        --) shift; break ;;
        *) sed -n '4p' "$0" >&2; exit 2 ;;
    esac
done
test -n "$x64$arm64" || { echo 'no program given' >&2; exit 2; }
programs=$(mktemp -d "${TMPDIR:-/tmp}/bb-programs.XXXXXX")
trap 'rm -rf "$programs"' EXIT
platforms=
add() { # PROGRAM DOCKER_ARCH ELF_MACHINE_HEX
    mkdir -p "$programs/$2"
    case $(od -An -tx1 -N2 "$1" | tr -d ' ') in
        1f8b) gzip -dc "$1" >"$programs/$2/blood-browser" ;;
        *) cp "$1" "$programs/$2/blood-browser" ;;
    esac
    machine=$(od -An -tx1 -j18 -N2 "$programs/$2/blood-browser" | tr -d ' ')
    test "$machine" = "$3" || { echo "$1 is not a Linux program for $2" >&2; exit 1; }
    chmod 755 "$programs/$2/blood-browser"
    platforms=${platforms:+$platforms,}linux/$2
}
test -z "$x64" || add "$x64" amd64 3e00
test -z "$arm64" || add "$arm64" arm64 b700
case " $* " in *" -t "*|*" --tag "*|*" --tag="*) tag= ;; *) tag="-t blood-browser:test" ;; esac
load=
case $platforms in *,*) ;; *) case " $* " in *" --push "*|*" --output"*) ;; *) load=--load ;; esac ;; esac
# shellcheck disable=SC2086
docker buildx build -f "$here/packaging/docker/Dockerfile" --build-context "programs=$programs" \
    --platform "$platforms" $tag $load "$@" "$here"
