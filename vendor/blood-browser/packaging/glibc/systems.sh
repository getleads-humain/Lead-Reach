#!/bin/sh
# Runs a Linux program on real containers of older and newer systems: doctor, html, screenshot, serve --cdp and mcp.
#
#   packaging/glibc/systems.sh PROGRAM [IMAGE ...]
#
# Each container gets only what doctor asks for on a plain server: the CA certificates and one font package. Containers share the host's network, so the DevTools check (cdp-check.mjs, Node 22+) runs here.
# Needs Docker and the internet (example.com). PLATFORM=linux/arm64 runs another architecture's images (under QEMU
# with binfmt, if this machine is not that architecture).
set -eu
test $# -ge 1 || { sed -n '4p' "$0" >&2; exit 2; }
here=$(cd "$(dirname "$0")" && pwd)
program=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
shift
test $# -gt 0 || set -- debian:10 ubuntu:20.04 debian:11 ubuntu:22.04 debian:12 amazonlinux:2023 redhat/ubi8 redhat/ubi9 ubuntu:24.04 fedora:latest
port=19400
status=0
summary=
for image in "$@"; do
    port=$((port + 1))
    name=bbsys-$$-$port
    echo "== $image"
    docker run -d --rm ${PLATFORM:+--platform "$PLATFORM"} --name "$name" --network host -v "$program:/usr/local/bin/blood-browser:ro" "$image" sleep 600 >/dev/null
    inside() { docker exec -i "$name" "$@"; }
    # The CA store and fonts, as doctor asks. Debian 10 moved to the archive, and Debian 11's
    # security pool is gone; their images still point there.
    inside sh -c 'if command -v apt-get >/dev/null; then
            grep -qs "VERSION_ID=\"10\"" /etc/os-release && sed -i "s|deb.debian.org|archive.debian.org|; /security/d; /updates/d" /etc/apt/sources.list
            grep -qs "VERSION_ID=\"11\"" /etc/os-release && sed -i "/security/d" /etc/apt/sources.list
            apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ca-certificates fonts-dejavu-core >/dev/null
        elif command -v dnf >/dev/null; then dnf install -y -q ca-certificates dejavu-sans-fonts >/dev/null
        elif command -v microdnf >/dev/null; then microdnf install -y ca-certificates dejavu-sans-fonts >/dev/null
        elif command -v yum >/dev/null; then yum install -y -q ca-certificates dejavu-sans-fonts >/dev/null; fi' >/dev/null 2>&1 || :
    glibc=$(inside sh -c 'ldd --version 2>&1 | head -1 | sed "s/.* //"')
    result=ok
    check() { # NAME COMMAND...: prints the outcome, keeps going
        what=$1; shift
        if out=$("$@" 2>&1); then echo "  ok   $what"; else echo "  FAIL $what"; echo "$out" | tail -5 | sed 's/^/       /'; result=FAIL; fi
    }
    check doctor inside blood-browser doctor
    check 'html example.com' sh -c "docker exec $name blood-browser html example.com | grep -q '<title>Example Domain</title>'"
    check 'screenshot example.com' sh -c "docker exec $name blood-browser screenshot example.com -o /tmp/page.png &&
        docker exec $name sh -c 'head -c 8 /tmp/page.png' | od -An -tx1 | tr -d ' \n' | grep -qx 89504e470d0a1a0a"
    check 'mcp over stdio' node "$here/mcp-check.mjs" docker exec -i "$name" blood-browser mcp
    docker exec -d "$name" blood-browser serve --cdp --port "$port"
    for _ in $(seq 50); do curl -fsS "http://127.0.0.1:$port/json/version" >/dev/null 2>&1 && break; sleep 0.2; done
    check 'serve --cdp, a tab loads example.com' node "$here/cdp-check.mjs" "$port" https://example.com/ 'Example Domain'
    docker rm -f "$name" >/dev/null
    summary="$summary$result $image (glibc $glibc)
"
    test "$result" = ok || status=1
done
printf '\n%s' "$summary"
exit "$status"
