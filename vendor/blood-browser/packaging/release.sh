#!/bin/sh
# Makes the files of a release from built programs:
#   packaging/release.sh OUT_DIR linux-x64=PROGRAM [linux-arm64=PROGRAM] [macos-arm64=PROGRAM] [windows-x64=PROGRAM.exe]
#   packaging/release.sh PROGRAM OUT_DIR                        (Linux x86-64 only, as before)
# The Publish workflow uploads these files after the release checks pass.
set -eu
usage() { sed -n '2,5p' "$0" >&2; exit 2; }
test $# -ge 2 || usage
case $1 in
    *=*) usage ;;
esac
case $2 in
    *=*) out=$1; shift ;;
    *) test $# -eq 2 || usage; out=$2; set -- "linux-x64=$1" ;;
esac
here=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$out"
names=
for pair; do
    system=${pair%%=*} program=${pair#*=}
    case $system in
        linux-x64|linux-arm64|macos-arm64)
            file=blood-browser-$system.gz
            gzip -9nc "$program" >"$out/$file" ;;
        windows-x64)
            file=blood-browser-$system.exe
            cp "$program" "$out/$file" ;;
        *) echo "unknown system $system" >&2; exit 2 ;;
    esac
    names="$names $file"
done
{
    cat "$here/LICENSE" "$here/THIRD-PARTY.md"
    for file in UNICODE-LICENSE.txt pkg/fonts/OFL.txt pkg/avif/NOTICE pkg/webcrypto/LICENSE packaging/blood-notices.md; do
        printf '\n\n======== %s ========\n\n' "$file"
        cat "$here/$file"
    done
} >"$out/NOTICES.txt"
cp "$here/install.sh" "$out/install.sh"
cp "$here/install.ps1" "$out/install.ps1"
if command -v sha256sum >/dev/null; then sum=sha256sum; else sum='shasum -a 256'; fi
# shellcheck disable=SC2086
(cd "$out" && $sum $names NOTICES.txt install.sh install.ps1 >SHA256SUMS && cat SHA256SUMS)
