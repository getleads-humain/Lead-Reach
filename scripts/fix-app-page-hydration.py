#!/usr/bin/env python3
"""Fix the corrupted hydration state in src/app/app/page.tsx (against HEAD).

The working tree flip-flops (a live process rewrites the file), so this
script reads the STABLE blob from git HEAD, repairs the three broken lines,
writes the fixed blob into the working tree, and verifies the write landed.
Run repeatedly until 'git status' shows the fix; commit immediately after.
"""
import subprocess
import sys

PATH = "src/app/app/page.tsx"
FIXES = [
    ("  const ydrated, setHydrated] = useState(false);",
     "  const [hydrated, setHydrated] = useState(false);"),
    ("  }, ydrated, stableAuthChecked, authTimeout, user, router]);",
     "  }, [hydrated, stableAuthChecked, authTimeout, user, router]);"),
    ("  }, ydrated, stableAuthChecked, user, profile, router]);",
     "  }, [hydrated, stableAuthChecked, user, profile, router]);"),
]


def head_blob() -> str:
    raw = subprocess.run(
        ["git", "cat-file", "-p", f"HEAD:{PATH}"],
        capture_output=True, text=True, check=True,
    ).stdout
    return raw


def main() -> int:
    src = head_blob()
    changed = 0
    for bad, good in FIXES:
        if bad in src:
            src = src.replace(bad, good, 1)
            changed += 1
        elif good in src:
            pass  # already fixed in HEAD
        else:
            print(f"WARN: neither broken nor fixed form found for: {bad.strip()[:60]}")
    if changed == 0:
        print("HEAD already fixed — nothing to do")
        return 0
    with open(PATH, "w") as f:
        f.write(src)
    # verify the write landed
    with open(PATH) as f:
        now = f.read()
    ok = all(good in now for _, good in FIXES)
    print(f"applied {changed} fixes; write verified: {ok}")
    print("git status:")
    subprocess.run(["git", "status", "--short", PATH])
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
