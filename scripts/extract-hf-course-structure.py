#!/usr/bin/env python3
"""Extract course structures (units + lessons with titles) from cloned HF repos."""
import os, re, json, glob

R = "/tmp/hf-courses"
out = {}

def title_of(path):
    try:
        with open(path, encoding="utf-8", errors="ignore") as f:
            txt = f.read(4000)
    except Exception:
        return None
    m = re.search(r'^\s*title:\s*["\']?(.+?)["\']?\s*$', txt, re.M)
    if m:
        return m.group(1).strip()
    m = re.search(r'^#\ (.+)$', txt, re.M)
    return m.group(1).strip() if m else None

def scan_units(repo, pattern, unit_from="path"):
    """pattern like 'units/en/unit*' — group lessons by unit dir."""
    files = sorted(glob.glob(os.path.join(R, repo, pattern)))
    units = {}
    for f in files:
        if "_versions" in f or "images" in f: continue
        rel = os.path.relpath(f, os.path.join(R, repo))
        parts = rel.split(os.sep)
        # find unit dir name
        ud = None
        for p in parts:
            if re.match(r'^(unit|chapter)\d+$', p):
                ud = p
                break
        if not ud: continue
        t = title_of(f)
        if not t: continue
        units.setdefault(ud, []).append({"file": rel, "title": t})
    return units

repos = {
  "course": "chapters/en/chapter*/*.mdx",
  "context-course": "units/en/unit*/*.mdx",
  "training-agents-course": "units/en/unit*/*.mdx",
  "robotics-course": "units/unit*/*.mdx",
  "smol-course": "units/en/unit*/*.mdx",
  "agents-course": "units/en/unit*/*.mdx",
  "deep-rl-class": "units/en/unit*/*.mdx",
  "audio-transformers-course": "chapters/en/chapter*/*.mdx",
  "making-games-with-ai-course": "units/en/unit*/*.mdx",
  "ml-for-3d-course": "units/en/unit*/*.mdx",
  "computer-vision-course": "chapters/en/chapter*/*.mdx",
}
for repo, pat in repos.items():
    full = os.path.join(R, repo, pat)
    if not glob.glob(full):
        # fallback: discover structure
        print(f"!! no match for {repo} pattern {pat}")
        for root, dirs, files in os.walk(os.path.join(R, repo)):
            depth = root.replace(os.path.join(R, repo), "").count(os.sep)
            if depth < 3 and dirs:
                print("   ", root.replace(R+"/",""), "->", dirs[:10])
            if depth >= 3: dirs[:] = []
        continue
    units = scan_units(repo, pat)
    out[repo] = units
    n_lessons = sum(len(v) for v in units.values())
    print(f"== {repo}: {len(units)} units, {n_lessons} lessons")

with open("/tmp/hf-courses/structure.json", "w") as f:
    json.dump(out, f, indent=1)
print("\nsaved /tmp/hf-courses/structure.json")
