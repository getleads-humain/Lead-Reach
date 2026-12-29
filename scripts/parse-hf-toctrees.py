#!/usr/bin/env python3
"""Parse _toctree.yml files from HF course repos into structured course data."""
import os, re, json, glob

R = "/tmp/hf-courses"
out = {}

def parse_toctree(path):
    """Parse simple YAML toctree: - title / sections: - local / title."""
    units = []
    cur = None
    with open(path, encoding="utf-8") as f:
        lines = f.readlines()
    for ln in lines:
        if re.match(r'^\s*-\s+title:\s*(.+)$', ln):
            t = re.match(r'^\s*-\s+title:\s*(.+)$', ln).group(1).strip().strip('"').strip("'")
            # top-level unit title: the "- title:" line at indent 0
            if re.match(r'^- ', ln):
                cur = {"title": t, "lessons": [], "locals": []}
                units.append(cur)
        elif re.match(r'^\s*-\s+local:\s*(\S+)\s*$', ln):
            local = re.match(r'^\s*-\s+local:\s*(\S+)\s*$', ln).group(1)
            if cur is not None:
                cur.setdefault("locals", []).append(local)
    return units

def attach_titles(units, base_dir, lang_prefix):
    """Find lesson title from mdx frontmatter for each local."""
    for u in units:
        for i, loc in enumerate(u.get("locals", [])):
            t = None
            for ext in (".mdx", ".md"):
                p = os.path.join(base_dir, lang_prefix, loc + ext)
                if os.path.exists(p):
                    with open(p, encoding="utf-8", errors="ignore") as f:
                        head = f.read(2500)
                    m = re.search(r'^\s*title:\s*["\']?(.+?)["\']?\s*$', head, re.M)
                    t = m.group(1).strip().strip('"').strip("'") if m else None
                    break
            u["lessons"].append({"local": loc, "title": t or loc})

targets = {
    "context-course": ("units/en", "units"),
    "training-agents-course": ("units/en", "units"),
    "robotics-course": ("units/en", "units"),
    "smol-course": ("units/en", "units"),
    "agents-course": ("units/en", "units"),
    "making-games-with-ai-course": ("units/en", "units"),
    "ml-for-3d-course": ("units/en", "units"),
    "deep-rl-class": ("units/en", "units"),
}
for repo, (tdir, _) in targets.items():
    base = os.path.join(R, repo, tdir)
    tct = os.path.join(base, "_toctree.yml")
    if not os.path.exists(tct):
        # search any toctree
        cands = glob.glob(os.path.join(R, repo, "**/_toctree.yml"), recursive=True)
        cands = [c for c in cands if "/en/" in c]
        if cands: tct = cands[0]; base = os.path.dirname(tct)
        else:
            print(f"!! no toctree in {repo}"); continue
    units = parse_toctree(tct)
    # toctree base may be units/en — locals are like unit0/1 relative to that
    attach_titles(units, base, "")
    out[repo] = [{"title": u["title"], "lessons": u["lessons"]} for u in units]
    print(f"== {repo}: {len(units)} units, {sum(len(u['lessons']) for u in units)} lessons")

with open("/tmp/hf-courses/toctrees.json", "w") as f:
    json.dump(out, f, indent=1, ensure_ascii=False)
print("saved /tmp/hf-courses/toctrees.json")
