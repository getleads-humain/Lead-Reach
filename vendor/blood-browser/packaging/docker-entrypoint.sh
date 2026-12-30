#!/bin/sh
# Starts Blood Browser in a container.
#   no arguments          browser control on port 9222: CDP, WebDriver and WebDriver BiDi
#   api [OPTIONS]         the HTTP rendering API on port 9222
#   anything else         that command: screenshot, markdown, doctor, mcp ...
set -eu
case "${1:-cdp}" in
  cdp|api) mode=${1:-cdp}; [ $# -eq 0 ] || shift;;
  --version|-V) exec blood-browser "$@";;
  -*) mode=cdp;;
  *) exec blood-browser "$@";;
esac
if [ -n "${BLOOD_BROWSER_TOKEN_FILE:-}" ]; then BLOOD_BROWSER_TOKEN=$(cat "$BLOOD_BROWSER_TOKEN_FILE"); fi
if [ -z "${BLOOD_BROWSER_TOKEN:-}" ]; then
  # Never reuse a path in a shared temp directory or fall back to logging the token.
  BLOOD_BROWSER_TOKEN=$(tr -d - < /proc/sys/kernel/random/uuid)
  # Use a private directory and enforce the file mode even with inherited default ACLs.
  if ! token_dir=$(umask 077 && mktemp -d -- "${TMPDIR:-/tmp}/blood-browser.XXXXXXXXXX") ||
     ! (umask 077 && set -C &&
        printf '%s\n' "$BLOOD_BROWSER_TOKEN" > "$token_dir/token" &&
        chmod 600 "$token_dir/token"); then
    echo "Cannot save the generated token. Set BLOOD_BROWSER_TOKEN or BLOOD_BROWSER_TOKEN_FILE, or provide a writable TMPDIR." >&2
    exit 1
  fi
  printf 'Generated token file: %s/token\n' "$token_dir" >&2
  echo "Read it with: docker exec CONTAINER cat PATH" >&2
  if [ "$mode" = cdp ]; then echo "Send it as Authorization: Bearer TOKEN, or connect to ws://127.0.0.1:9222/?token=TOKEN (with the port you published)" >&2; fi
fi
export BLOOD_BROWSER_TOKEN
if [ "$mode" = api ]; then exec blood-browser serve --host 0.0.0.0 --port 9222 "$@"; fi
exec blood-browser serve --cdp --webdriver --host=0.0.0.0 --port=9222 "$@"
