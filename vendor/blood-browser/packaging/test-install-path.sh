#!/bin/sh
# Run from the checkout on a supported release host. No downloads or real shell profiles.
set -eu
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
case "$(uname -s) $(uname -m)" in
    'Linux x86_64') asset=blood-browser-linux-x64.gz ;;
    'Linux aarch64'|'Linux arm64') asset=blood-browser-linux-arm64.gz ;;
    'Darwin arm64') asset=blood-browser-macos-arm64.gz ;;
    *) exit 0 ;;
esac
printf '#!/bin/sh\necho fixture\n' | gzip >"$tmp/$asset"
(
    cd "$tmp"
    if command -v sha256sum >/dev/null; then sha256sum "$asset"; else shasum -a 256 "$asset"; fi
) >"$tmp/SHA256SUMS"

export HOME="$tmp/Patel's \"work\" \$team" SHELL=/bin/bash
mkdir -p "$HOME"
unset team
for run in 1 2; do
    sh install.sh --from "$tmp" --prefix "$HOME/.local" >"$tmp/log"
done
test "$(grep -c '^export PATH=' "$HOME/.bashrc")" = 1
check_path() {
    (
        before=$PATH
        . "$1"
        test "$PATH" = "$HOME/.local/bin:$before"
        test "$(command -v blood-browser)" = "$HOME/.local/bin/blood-browser"
    )
}
check_path "$HOME/.bashrc"
sed -n 's/^  export PATH=/export PATH=/p' "$tmp/log" >"$tmp/instruction"
check_path "$tmp/instruction"
