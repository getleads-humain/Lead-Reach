#!/bin/sh
# From the repository root, against a clean image. Pass e.g. debian:12.
# No private repo credentials or host caches are passed into the container.
set -eu
image=${1:?expected ubuntu:22.04, ubuntu:24.04, debian:12 or fedora:latest}
# Expand the script variables inside the container, not on the host.
# shellcheck disable=SC2016
git archive HEAD | timeout 1800 docker run --rm -i "$image" sh -ec '
    if test -f /etc/fedora-release; then
        dnf install -y clang lld git ca-certificates liberation-fonts-all tar gzip findutils </dev/null
    else
        export DEBIAN_FRONTEND=noninteractive
        apt-get update -qq </dev/null
        apt-get install -y --no-install-recommends git curl ca-certificates fonts-liberation </dev/null
        . /etc/os-release
        case "$VERSION_ID" in
            12) apt-get install -y --no-install-recommends clang-16 lld-16 </dev/null ;;
            24.04) apt-get install -y --no-install-recommends clang-18 lld-18 </dev/null ;;
        esac
    fi
    mkdir /origin && cd /origin
    tar xf -
    if grep -q "^VERSION_CODENAME=jammy" /etc/os-release; then sh packaging/jammy-llvm.sh; fi
    git init -q
    git add .
    git -c user.email=installer@example.invalid -c user.name=test commit -qm source
    git clone -q /origin /clone
    cd /clone
    export PREFIX="/tmp/test prefix"
    ./install.sh doctor
    ./install.sh build
    bin="$PREFIX/bin/blood-browser"
    "$bin" version
    "$bin" doctor
    "$bin" text --html "<p>Portable</p>" > /tmp/result
    grep Portable /tmp/result
    "$bin" screenshot --html "<p>Portable</p>" -o /tmp/test.png
    test -s /tmp/test.png
    "$bin" text -j 2 "data:text/html,first" "data:text/html,second" > /tmp/batch
    grep first /tmp/batch && grep second /tmp/batch || exit 1
    git -C /origin -c user.email=installer@example.invalid -c user.name=test commit -qm update --allow-empty
    ./install.sh build update
    test "$(git rev-parse HEAD)" = "$(git -C /origin rev-parse HEAD)"
    "$bin" version
    ./install.sh uninstall
    test ! -e "$bin"
    test -x "$HOME/.blood/bin/blood"
'
