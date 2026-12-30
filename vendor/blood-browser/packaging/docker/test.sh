#!/bin/sh
# Tests an image of packaging/docker/Dockerfile:  packaging/docker/test.sh IMAGE [PLATFORM]
# One-shot commands without --init, stdin for MCP, non-root, fonts, the token rule, CDP with and without the token,
# the HTTP API, the health check and a stop on SIGTERM. Needs the internet (example.com), curl and Node 22+.
set -eu
test $# -ge 1 || { sed -n '2p' "$0" >&2; exit 2; }
image=$1
platform=${2:+--platform=$2}
here=$(cd "$(dirname "$0")/.." && pwd)
name=bbimg-$$
failed=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; failed=$((failed + 1)); }
check() { what=$1; shift; if out=$("$@" 2>&1); then ok "$what"; else bad "$what"; echo "$out" | tail -5 | sed 's/^/     /'; fi; }
cleanup() { docker rm -f "$name" "$name-api" "$name-open" >/dev/null 2>&1 || :; }
trap cleanup EXIT
run() { docker run --rm $platform "$image" "$@"; }

# Let the servers start and Docker probe health during the one-shot checks.
docker run -d --name "$name" $platform -p 127.0.0.1::9222 -e BLOOD_BROWSER_TOKEN=secret-for-test "$image" >/dev/null
docker run -d --name "$name-open" $platform -p 127.0.0.1::9222 "$image" >/dev/null

check 'version' sh -c "docker run --rm $platform $image version | grep -qx 'blood-browser [0-9.]*'"
version_flag() {
    expected=$(run version) || return 1
    actual=$(run "$1" 2>&1) || return 1
    test "$actual" = "$expected"
}
check '--version matches version without server output' version_flag --version
check '-V matches version without server output' version_flag -V
check 'docker run --rm IMAGE html example.com' sh -c "docker run --rm $platform $image html example.com | grep -q '<title>Example Domain</title>'"
check 'screenshot to stdout is a PNG' sh -c "docker run --rm $platform $image screenshot --html '<h1>Hi</h1>' -o - | head -c 8 | od -An -tx1 | tr -d ' \n' | grep -qx 89504e470d0a1a0a"
check 'exit status comes through (bad host: 4)' sh -c "docker run --rm $platform $image html nonexistent.invalid; test \$? -eq 4"
check 'runs as nobody, not root' sh -c "test \"\$(docker run --rm $platform --entrypoint id $image -u)\" = 65534"
check 'fonts and CA roots (doctor)' sh -c "docker run --rm $platform $image doctor | tee /dev/stderr | grep -q 'system font files: [1-9]' && docker run --rm $platform $image doctor | grep -q 'trusted roots: [1-9]'"
check 'mcp over stdin and stdout' node "$here/glibc/mcp-check.mjs" docker run --rm -i $platform "$image" mcp
check 'read-only root, no capabilities (as compose.yaml)' sh -c "docker run --rm $platform --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true $image html example.com | grep -q 'Example Domain'"

# Without a token the container makes one up and writes it to a file, not the log; nothing answers without it.
port=$(docker port "$name-open" 9222/tcp | head -1 | sed 's/.*://')
for _ in $(seq 50); do
    token_file=$(docker logs "$name-open" 2>&1 | sed -n 's/^Generated token file: //p')
    token=$(docker exec "$name-open" cat -- "$token_file" 2>/dev/null || :)
    if test -n "$token" && curl -fsS -H "Authorization: Bearer $token" "http://127.0.0.1:$port/json/version" >/dev/null 2>&1; then
        break
    fi
    sleep 0.2
done
check 'no token given: one is made up and written to a file' test -n "$token"
token_not_logged() {
    logs=$(docker logs "$name-open" 2>&1) || return 1
    case "$logs" in *"$token"*) return 1;; esac
}
check 'the made-up token is not in the log' token_not_logged
check 'private token directory' test "$(docker exec "$name-open" stat -c %a "${token_file%/*}")" = 700
check 'the token file is readable only by its owner' test "$(docker exec "$name-open" stat -c %a "$token_file")" = 600
check 'CDP refuses a request without the token' sh -c "! curl -fsS http://127.0.0.1:$port/json/version"
check 'CDP answers with the made-up token' curl -fsS -H "Authorization: Bearer $token" "http://127.0.0.1:$port/json/version"

# Exercise the entrypoint without starting another listener.
check 'a fresh path despite a pre-existing file or symlink' docker exec -i "$name-open" sh -e <<'SH'
    TMPDIR=$(mktemp -d)
    export TMPDIR
    old=$TMPDIR/blood-browser-token
    echo keep > "$old"
    chmod 644 "$old"
    docker-entrypoint.sh api --help >/dev/null 2>&1
    mv "$old" "$TMPDIR/original"
    ln -s original "$old"
    docker-entrypoint.sh api --help >/dev/null 2>&1
    test "$(cat "$TMPDIR/original")" = keep
    test -L "$old"
    set -- "$TMPDIR"/blood-browser.*/token
    test "$#" = 2
SH
read_only_token() {
    if output=$(docker run --rm ${platform:+"$platform"} --read-only "$image" api --help 2>&1); then return 1; fi
    case "$output" in *BLOOD_BROWSER_TOKEN_FILE*) ;; *) return 1;; esac
    ! printf '%s\n' "$output" | grep -Eq '[0-9a-f]{32}'
}
check 'unwritable /tmp: fail without logging a token' read_only_token

# CDP with a token of our own: a DevTools client loads a page. The health check turns healthy.
port=$(docker port "$name" 9222/tcp | head -1 | sed 's/.*://')
for _ in $(seq 50); do curl -fsS -H 'Authorization: Bearer secret-for-test' "http://127.0.0.1:$port/json/version" >/dev/null 2>&1 && break; sleep 0.2; done
check 'CDP: webSocketDebuggerUrl with the token' sh -c "curl -fsS -H 'Authorization: Bearer secret-for-test' http://127.0.0.1:$port/json/version | grep -q webSocketDebuggerUrl"
check 'CDP: a DevTools client loads example.com' env BLOOD_BROWSER_TOKEN=secret-for-test node "$here/glibc/cdp-check.mjs" "$port" https://example.com/ 'Example Domain'
health=
for _ in $(seq 40); do health=$(docker inspect -f '{{.State.Health.Status}}' "$name"); test "$health" = healthy && break; sleep 1; done
check "health check: $health" test "$health" = healthy
start=$(date +%s)
docker stop -t 20 "$name" >/dev/null
check "stops on SIGTERM in $(( $(date +%s) - start )) s, exit $(docker inspect -f '{{.State.ExitCode}}' "$name" 2>/dev/null || echo gone)" test $(( $(date +%s) - start )) -lt 15

# The HTTP API.
docker run -d --name "$name-api" $platform -p 127.0.0.1::9222 -e BLOOD_BROWSER_TOKEN=secret-for-test "$image" api >/dev/null
port=$(docker port "$name-api" 9222/tcp | head -1 | sed 's/.*://')
for _ in $(seq 50); do curl -fsS -H 'Authorization: Bearer secret-for-test' "http://127.0.0.1:$port/ready" >/dev/null 2>&1 && break; sleep 0.2; done
check 'api: /v1/html with the token' sh -c "curl -fsS -H 'Authorization: Bearer secret-for-test' -H 'Content-Type: application/json' -d '{\"url\":\"https://example.com\"}' http://127.0.0.1:$port/v1/html | grep -q 'Example Domain'"
check 'api: 401 without it' sh -c "test \"\$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$port/v1/html -H 'Content-Type: application/json' -d '{}')\" = 401"

echo "image size (docker image inspect): $(docker image inspect -f '{{.Size}}' "$image" | awk '{printf "%.0f MB", $1 / 1e6}')"
test "$failed" = 0 && echo 'all passed' || { echo "$failed failed"; exit 1; }
