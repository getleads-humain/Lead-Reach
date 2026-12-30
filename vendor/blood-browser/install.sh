#!/bin/sh
# Blood Browser in one step: fetches the finished program, checks it and puts it in ~/.local/bin.
#
#   ./install.sh [install|build|doctor|update|uninstall] [--prefix DIR] [--version TAG] [--from DIR]
#
#   install     the finished program for Linux (x86-64, Arm64) or an Apple silicon Mac (default). No checkout, compiler or administrator
#   build       compile it from this checkout: Linux and macOS, about 20 GB of memory, 5 to 20 minutes
#   toolchain   install the pinned verified Blood toolchain and fetch packages
#   doctor      say what building would still need
#   update      install the newest version again; with `build` before it, pull and compile
#   uninstall   remove the program
set -eu
repo=context-dot-dev/blood-browser
usage() { sed -n '4,10p' "$0" 2>/dev/null | sed 's/^# \{0,1\}//' >&2 || :; exit 2; }
if test "$(id -u)" = 0; then prefix=${PREFIX:-/usr/local}; else prefix=${PREFIX:-"${HOME:-}/.local"}; fi
action=install release=latest from=
while test $# -gt 0; do
    case $1 in
        install|build|toolchain|doctor|uninstall) action=$1 ;;
        update) if test "$action" = build; then action=update-build; fi ;;
        --prefix|--version|--from) test $# -ge 2 || usage
            case $1 in --prefix) prefix=$2 ;; --version) release=$2 ;; --from) from=$2 ;; esac; shift ;;
        *) usage ;;
    esac
    shift
done
test -n "$prefix" || usage
case "$prefix" in /*) ;; *) prefix=$PWD/$prefix ;; esac
case "$from" in ''|/*) ;; *) from=$PWD/$from ;; esac
dest=$prefix/bin/blood-browser
receipt=$prefix/bin/.blood-browser-installer
work=
stage=
receipt_stage=
receipt_digest=
trap 'test -z "$work" || rm -rf "$work"; test -z "$stage" || rm -f "$stage"; test -z "$receipt_stage" || rm -f "$receipt_stage"' EXIT

place() { # FILE: into the prefix, in one step
    mkdir -p "$prefix/bin"
    test ! -d "$dest" || { echo "$dest is a directory" >&2; exit 1; }
    stage=$(mktemp "$dest.XXXXXXXX")
    cat "$1" >"$stage"
    chmod 755 "$stage"
    "$stage" version >/dev/null || { echo "The program doesn't start on this machine." >&2; exit 1; }
    mv -f "$stage" "$dest"
    if test -n "$receipt_digest"; then
        receipt_stage=$(mktemp "$prefix/bin/.blood-browser-installer.XXXXXXXX")
        printf '%s\n' "$receipt_digest" >"$receipt_stage"
        chmod 644 "$receipt_stage"
        mv -f "$receipt_stage" "$receipt"
        receipt_stage=
        receipt_digest=
    fi
    stage=
    echo "Installed $("$dest" version): $dest"
}
on_path() { # new terminals find it; this one needs the printed line
    case ":$PATH:" in *":$prefix/bin:"*) return ;; esac
    # Keep the directory literal when the next shell reads the command.
    quoted=$(printf '%s\n' "$prefix/bin" | sed "s/'/'\\\\''/g")
    line="export PATH='$quoted':\"\$PATH\""
    case ${SHELL:-} in */zsh) rc=$HOME/.zshrc ;; */bash) rc=$HOME/.bashrc ;; *) rc= ;; esac
    if test -n "$rc" && test "$prefix" = "$HOME/.local" && ! grep -qsF -e "$prefix/bin" -e "$line" "$rc"; then
        printf '\n# Blood Browser\n%s\n' "$line" >>"$rc"
        echo "Added $prefix/bin to PATH in $rc. For this terminal, run:"
    else
        echo "To find it, run:"
    fi
    printf '  %s\n' "$line"
}

finished() {
    no() { echo "There is no finished program for this machine: $1. Source builds for unsupported CPUs have not been verified." >&2; exit 1; }
    case "$(uname -s) $(uname -m)" in
        'Linux x86_64') asset=blood-browser-linux-x64.gz
            grep -qw avx2 /proc/cpuinfo || no 'the processor has no AVX2' ;;
        'Linux aarch64'|'Linux arm64') asset=blood-browser-linux-arm64.gz
            grep -qw asimddp /proc/cpuinfo || no 'the processor has no dot-product instructions (Armv8.2)' ;;
        'Darwin arm64') asset=blood-browser-macos-arm64.gz
            test "$(sw_vers -productVersion | cut -d. -f1)" -ge 15 || no "it needs macOS 15 or later, this is $(sw_vers -productVersion)" ;;
        'Darwin x86_64') no 'the Mac program needs Apple silicon' ;;
        *) no "there are programs for Linux on x86-64 and Arm64 and for macOS on Apple silicon, this is $(uname -s) on $(uname -m)" ;;
    esac
    if test "$(uname -s)" = Linux; then
        glibc=$(getconf GNU_LIBC_VERSION 2>/dev/null | sed 's/glibc //')
        test -n "$glibc" || no 'it needs glibc'
        test "$(printf '%s\n2.28\n' "$glibc" | sort -V | head -1)" = 2.28 ||
            no "it needs glibc 2.28 or later (Ubuntu 20.04, Debian 10, RHEL 8, Amazon Linux 2023), this is $glibc"
    fi
    work=$(mktemp -d "${TMPDIR:-/tmp}/blood-browser.XXXXXXXX")
    if test -n "$from"; then
        cp "$from/$asset" "$from/SHA256SUMS" "$work/"
    else
        command -v curl >/dev/null || { echo 'Missing curl.' >&2; exit 1; }
        case $release in latest) at=latest/download ;; *) at=download/$release ;; esac
        for name in SHA256SUMS "$asset"; do
            curl -fsSL --proto '=https' --proto-redir '=https' --retry 2 --max-time 300 -o "$work/$name" \
                "https://github.com/$repo/releases/$at/$name" || { echo "Can't download $name." >&2; exit 1; }
        done
    fi
    if command -v sha256sum >/dev/null; then sum=sha256sum; else sum='shasum -a 256'; fi
    (cd "$work" && grep " $asset\$" SHA256SUMS >sum && $sum -c sum >/dev/null 2>&1) ||
        { echo "$asset doesn't match its SHA-256. Nothing was installed." >&2; exit 1; }
    gunzip -c "$work/$asset" >"$work/blood-browser"
    # Hash staged verified bytes; place publishes the receipt only after moving the binary.
    if command -v sha256sum >/dev/null; then receipt_digest=$(sha256sum "$work/blood-browser" | awk '{print $1}'); else receipt_digest=$(shasum -a 256 "$work/blood-browser" | awk '{print $1}'); fi
    place "$work/blood-browser"
    on_path
    if test "$(uname -s)" = Linux && test -z "$(find /usr/share/fonts /usr/local/share/fonts "${HOME:-/nonexistent}/.fonts" "${HOME:-/nonexistent}/.local/share/fonts" \
        -type f \( -iname '*.ttf' -o -iname '*.otf' -o -iname '*.ttc' \) -print 2>/dev/null | head -1)"; then
        echo "No system fonts found: text uses the one built in. Better, on Debian and Ubuntu: apt-get install fonts-liberation fonts-noto-color-emoji"
    fi
}

case $action in
    uninstall)
        rm -f "$dest" "$receipt"
        echo "Removed $dest; Blood and user data were not touched."
        exit ;;
    install) finished; exit ;;
esac
# From here on: building from a checkout. Never run as root just to install in ~/.local.
cd "$(dirname "$0")"
test -f workspace.blood || { echo 'Building needs a checkout of the repository.' >&2; exit 1; }
if test "$action" = update-build; then
    # Re-read the installer and pins after advancing the checked-out branch.
    git pull --ff-only
    exec ./install.sh build --prefix "$prefix"
fi
version=$(sed -n 's/.*toolchain: "\([0-9.]*\)".*/\1/p' workspace.blood)
test "$version" = 0.0.21 || { echo "update the pinned installer digest for Blood $version" >&2; exit 1; }
export PATH="$HOME/.blood/bin:$PATH"

# GNU timeout is not installed on stock macOS.
bounded() {
    seconds=$1; shift
    if command -v timeout >/dev/null; then timeout "$seconds" "$@"
    elif command -v gtimeout >/dev/null; then gtimeout "$seconds" "$@"
    else "$@"
    fi
}
missing=0
need() { echo "Missing $1. Fix: $2" >&2; missing=1; }
os=$(uname -s)
case "$os $(uname -m)" in
    'Darwin arm64')
        test "$(sw_vers -productVersion | cut -d. -f1)" -ge 15 || need 'macOS 15+' 'sudo softwareupdate --install --all'
        build_fix='xcode-select --install'
        font_fix='open -a "Font Book"  # Settings > Advanced > Reset Fonts'
        cert_fix='sudo softwareupdate --install --all'
        set -- /System/Library/Fonts /Library/Fonts "$HOME/Library/Fonts"
        test -s /System/Library/Keychains/SystemRootCertificates.keychain || need 'root Keychain' "$cert_fix" ;;
    'Linux x86_64'|'Linux aarch64')
        build_fix='sudo apt-get install clang-18 lld-18 curl git ca-certificates'
        font_fix='sudo apt-get install fonts-liberation'
        cert_fix='sudo apt-get install --reinstall ca-certificates'
        if test -f /etc/fedora-release; then
            build_fix='sudo dnf install clang lld curl git ca-certificates tar gzip findutils'
            font_fix='sudo dnf install liberation-fonts-all'
            cert_fix='sudo dnf reinstall ca-certificates'
        elif grep -qs '^VERSION_ID="12"$' /etc/os-release; then
            build_fix='sudo apt-get install clang-16 lld-16 curl git ca-certificates'
        elif grep -qs '^VERSION_ID="22.04"$' /etc/os-release; then
            build_fix='sudo apt-get install curl git ca-certificates && sudo sh packaging/jammy-llvm.sh'
        fi
        set -- /usr/share/fonts /usr/local/share/fonts "$HOME/.fonts" "${XDG_DATA_HOME:-$HOME/.local/share}/fonts"
        test -s /etc/ssl/certs/ca-certificates.crt || test -s /etc/pki/tls/certs/ca-bundle.crt ||
            test -s /etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem || test -s /etc/ssl/cert.pem ||
            need 'CA certificates' "$cert_fix" ;;
    *) echo "Unsupported platform: $(uname -sm)" >&2; exit 1 ;;
esac
for tool in git curl tar gzip; do command -v "$tool" >/dev/null || need "$tool" "$build_fix"; done
# Debian ships versioned tools without an unversioned clang.
compiler=
for cc in ${BLOOD_CC:+"$BLOOD_CC"} clang clang-22 clang-21 clang-20 clang-19 clang-18 clang-17 clang-16; do
    if command -v "$cc" >/dev/null; then
        major=$("$cc" --version 2>/dev/null | sed -n 's/.*clang version \([0-9]*\).*/\1/p' | head -1)
        if test "${major:-0}" -ge 16; then compiler=$(command -v "$cc"); break; fi
    fi
    test -z "${BLOOD_CC:-}" || break
done
if test -n "$compiler"; then
    export BLOOD_CC="$compiler"
    echo "Clang $major: $BLOOD_CC"
    # Links what ordinary use calls together: a page process maps far less of the program (tools/order).
    if test "$(uname -s)" = Linux && test -x tools/order/clang; then
        "$BLOOD_CC" -fuse-ld=lld -Wl,--version >/dev/null 2>&1 ||
            echo "Without lld the browser works the same but each page process takes more memory. To get it: install the package lld."
        export ORDER_CLANG="$BLOOD_CC" BLOOD_CC="$PWD/tools/order/clang" BLOOD_DIRECT_LD=0
    fi
else
    need 'Clang 16+' "$build_fix"
fi
# Fonts aren't required for a build (e.g. the build stage of a container).
fonts=$(find "$@" -type f \( -iname '*.ttf' -o -iname '*.otf' -o -iname '*.ttc' -o -iname '*.otc' -o -iname '*.dfont' \) -print 2>/dev/null | head -1)
if test -z "$fonts"; then
    echo "No system fonts found. Fix: $font_fix" >&2
    if test "$action" = doctor; then missing=1; fi
elif test "$action" = doctor && test "$os" = Linux && ! find "$@" -iname 'LiberationSans-Regular.*' -print 2>/dev/null | grep -q .; then
    # Pages render with any font, but four text layout tests measure this one.
    need 'the Liberation fonts (the tests need them)' "$font_fix"
fi
if test "$action" = doctor; then
    if ! blood --version 2>/dev/null | grep -Fq "blood $version "; then echo "Blood $version will be installed by ./install.sh build"; fi
    if test "$missing" = 0; then echo "Build prerequisites, system fonts and certificate store found."; fi
    exit "$missing"
fi
test "$missing" = 0 || exit 1

work=$(mktemp -d "${TMPDIR:-/tmp}/blood-browser.XXXXXXXX")
if ! blood --version 2>/dev/null | grep -Fq "blood $version "; then
    curl -fsSL --proto '=https' --proto-redir '=https' --retry 3 --max-time 60 -o "$work/install" \
        "https://raw.githubusercontent.com/anomalyco/blood/v$version/tools/install/install.sh"
    (
        cd "$work"
        echo '56f2d69efbca86a911f67daf073b426152a68a7cae29757f5aa83f20b8008a10  install' >digest
        if command -v sha256sum >/dev/null; then sha256sum -c digest; else shasum -a 256 -c digest; fi
    )
    bounded 600 sh "$work/install" --version "$version"
fi
blood --version | grep -F "blood $version "
bounded 300 blood pkg fetch
if test "$action" = toolchain; then
    exit 0
fi
# The disposable recipe was slower in both four-CPU comparisons.
# Default to it only on a fresh install with at least eight
# available Linux CPUs. Respect explicit choices and developer stores.
if test -z "${BLOOD_QUERY_V2_COLD+x}" && test -z "${BLOOD_OBJ_CACHE+x}" &&
    test ! -d .blood/store-main/k2-objects && test "$os" = Linux &&
    test "$(nproc 2>/dev/null || echo 1)" -ge 8; then
    export BLOOD_QUERY_V2_COLD=1
fi
# The compiler's own peak is about 17 GB, however many threads it has, and the system needs some too. Say so now, not after
# ten minutes, when the kernel ends the build.
if test "$os" = Linux && test -r /proc/meminfo && test -z "${BUILD_ANYWAY:-}"; then
    have=$(awk '/^(MemTotal|SwapTotal):/ { n += $2 } END { print int(n / 1048576 + 0.5) }' /proc/meminfo)
    if test "$have" -lt 20; then
        echo "Building takes about 17 GB, so memory and swap together should be 20 GB or more; this machine has $have GB." >&2
        echo "Add swap, for example: sudo fallocate -l 16G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile" >&2
        echo "BUILD_ANYWAY=1 builds all the same." >&2
        exit 1
    fi
fi
bounded 1800 blood build app.main -o "$work/blood-browser"
rm -f "$receipt"
place "$work/blood-browser"
on_path
