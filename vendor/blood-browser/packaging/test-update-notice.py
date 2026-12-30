#!/usr/bin/env python3
"""Offline PTY regression test for the daily update notice; standard library only."""
import errno
import hashlib
import os
import pathlib
import pty
import select
import subprocess
import sys
import tempfile
import time

if len(sys.argv) != 2:
    raise SystemExit("usage: test-update-notice.py BINARY")

binary = pathlib.Path(sys.argv[1]).resolve()
tag = "v9999.0.0"

with tempfile.TemporaryDirectory() as temporary:
    root = pathlib.Path(temporary)
    fake = root / "fake"
    fake.mkdir()
    fake_curl = fake / "curl"
    fake_curl.write_text(f'''#!/bin/sh
case "$*" in
  *releases/latest*) printf '{{"tag_name":"{tag}"}}' ;;
  *)
    out=; while test $# -gt 0; do
      if test "$1" = -o; then out=$2; break; fi
      shift
    done
    test -n "$out" || exit 91
    cat >"$out" <<'SH'
#!/bin/sh
p= r=
while test $# -gt 0; do
  case "$1" in --prefix) p=$2; shift;; --version) r=$2; shift;; esac
  shift
done
test "$p" = "$EXPECTED_PREFIX" || exit 92
test "$r" = "{tag}" || exit 93
mkdir -p "$p/bin"
tmp="$p/bin/blood-browser.new"
printf '#!/bin/sh\necho "blood-browser 9999.0.0"\n' >"$tmp"
chmod +x "$tmp"
mv -f "$tmp" "$p/bin/blood-browser"
SH
    chmod +x "$out"
    ;;
esac
''')
    fake_curl.chmod(0o755)

    def setup(name):
        prefix = root / name
        (prefix / "bin").mkdir(parents=True)
        destination = prefix / "bin" / "blood-browser"
        destination.write_bytes(binary.read_bytes())
        destination.chmod(0o755)
        receipt = hashlib.sha256(destination.read_bytes()).hexdigest()
        (prefix / "bin" / ".blood-browser-installer").write_text(receipt + "\n")
        return prefix, destination

    def run(destination, cache, answer, expect_prompt=True):
        environment = os.environ.copy()
        environment.update({"PATH": str(fake) + ":" + environment["PATH"], "XDG_CACHE_HOME": str(cache), "HOME": str(root), "TERM": "xterm", "EXPECTED_PREFIX": str(destination.parent.parent)})
        environment.pop("CI", None)
        environment.pop("BLOOD_BROWSER_NO_UPDATE_NOTIFIER", None)
        child, fd = pty.fork()
        if child == 0:
            os.execve(str(destination), [str(destination), "text", "--html", "<p>ok</p>"], environment)
        output = b""
        sent = False
        eof = False
        deadline = time.monotonic() + 8
        try:
            while time.monotonic() < deadline:
                if expect_prompt and not sent and b"Update now?" in output:
                    os.write(fd, b"\x04" if answer is None else answer)
                    sent = True
                ready, _, _ = select.select([fd], [], [], 0.1)
                if ready:
                    try:
                        chunk = os.read(fd, 8192)
                    except OSError as error:
                        if error.errno != errno.EIO:
                            raise
                        eof = True
                        break
                    if not chunk:
                        eof = True
                        break
                    output += chunk
                    continue
            if expect_prompt and not sent:
                raise AssertionError("no prompt: " + repr(output))
            if not eof:
                raise AssertionError("PTY did not reach EOF before deadline")
        finally:
            done, _ = os.waitpid(child, os.WNOHANG)
            if not done:
                os.kill(child, 9)
                os.waitpid(child, 0)
            os.close(fd)
        return output.decode(errors="replace")

    prefix, destination = setup("prefix with spaces")
    output = run(destination, root / "cache-enter", b"\n")
    assert f"Updated to {tag}" in output, output
    assert subprocess.check_output([destination, "version"], text=True).strip() == "blood-browser 9999.0.0"

    _, destination = setup("prefix no")
    no_cache = root / "cache-no"
    output = run(destination, no_cache, b"n\n")
    assert tag in output and "Updated to" not in output, output
    output = run(destination, no_cache, None, expect_prompt=False)
    assert "Update now?" not in output, output

    _, destination = setup("prefix eof")
    output = run(destination, root / "cache-eof", None)
    assert "Updated to" not in output, output

print("ok: update notice PTY enter/no/eof smoke")
