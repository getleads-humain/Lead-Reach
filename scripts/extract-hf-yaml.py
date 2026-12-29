#!/usr/bin/env python3
"""Authoritative extraction: parse all _toctree.yml via PyYAML → master.json."""
import os, re, json, yaml

R = "/tmp/hf-courses"
master = {}

def load(repo, rel):
    p = os.path.join(R, repo, rel)
    with open(p, encoding="utf-8") as f:
        return yaml.safe_load(f)

def flat_units(items):
    """Standard HF toctree: top-level list of {title, sections:[{local,title}]}."""
    out = []
    for u in items or []:
        lessons = []
        for s in u.get("sections") or []:
            if s.get("local") or s.get("newlocal"):
                t = s.get("title") or s.get("local")
                if isinstance(t, str):
                    t = t.strip()
                lessons.append({"local": s.get("local"), "newlocal": s.get("newlocal"), "title": t})
        out.append({"title": (u.get("title") or "").strip(), "lessons": lessons})
    return out

# standard toctrees (units/en or chapters/en)
specs = [
    ("course", "chapters/en/_toctree.yml"),
    ("audio-transformers-course", "chapters/en/_toctree.yml"),
    ("computer-vision-course", "chapters/en/_toctree.yml"),
    ("context-course", "units/en/_toctree.yml"),
    ("training-agents-course", "units/en/_toctree.yml"),
    ("robotics-course", "units/en/_toctree.yml"),
    ("smol-course", "units/en/_toctree.yml"),
    ("agents-course", "units/en/_toctree.yml"),
    ("making-games-with-ai-course", "units/en/_toctree.yml"),
    ("ml-for-3d-course", "units/en/_toctree.yml"),
    ("deep-rl-class", "units/en/_toctree.yml"),
    ("diffusion-models-class", "_toctree.yml"),
]
for repo, rel in specs:
    try:
        data = load(repo, rel)
        master[repo] = flat_units(data)
    except Exception as e:
        print(f"!! {repo}: {e}")

# cookbook: nested categories under top-level sections
data = load("cookbook", "notebooks/en/_toctree.yml")
cats = []
for top in data:
    for sec in top.get("sections") or []:
        lessons = []
        for s in sec.get("sections") or []:
            if s.get("local"):
                lessons.append({"local": s["local"], "title": (s.get("title") or s["local"]).strip()})
        if sec.get("title"):
            cats.append({"title": sec["title"].strip(), "lessons": lessons})
master["cookbook"] = cats

# --- attach frontmatter titles where toctree lesson lacks one or is a filename ---
def title_from_file(base, local):
    if not local: return None
    for ext in (".mdx", ".md", ".ipynb"):
        p = os.path.join(base, local + ext)
        if os.path.exists(p):
            with open(p, encoding="utf-8", errors="ignore") as f:
                head = f.read(2500)
            m = re.search(r'^\s*title:\s*["\']?(.+?)["\']?\s*$', head, re.M)
            if m: return m.group(1).strip().strip('"').strip("'")
    return None

bases = {
    "course": "chapters/en", "audio-transformers-course": "chapters/en",
    "computer-vision-course": "chapters/en",
}
for repo, base in bases.items():
    for u in master[repo]:
        for ls in u["lessons"]:
            t = ls["title"]
            if not t or re.match(r'^[a-z_/\d]+$', t or ""):
                ls["title"] = title_from_file(os.path.join(R, repo, base), ls["local"]) or t

with open("/tmp/hf-courses/master.json", "w") as f:
    json.dump(master, f, indent=1, ensure_ascii=False)

total = 0
for k, v in master.items():
    n = sum(len(u["lessons"]) for u in v)
    total += n
    print(f"{k}: {len(v)} units, {n} lessons")
print(f"TOTAL: {total} lessons across {len(master)} courses")
