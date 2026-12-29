#!/usr/bin/env python3
"""Final extraction: remaining 5 repos + merge into master course JSON."""
import os, re, json, glob

R = "/tmp/hf-courses"

def read(path, n=4000):
    with open(path, encoding="utf-8", errors="ignore") as f:
        return f.read(n)

def parse_simple_toctree(path):
    """Top-level units; each lesson = (local, title) pair in either order."""
    units, cur = [], None
    last_t, last_l = None, None
    def flush():
        nonlocal last_t, last_l
        if cur and last_l:
            cur["lessons"].append({"local": last_l, "title": last_t or last_l})
        last_t, last_l = None, None
    for ln in open(path, encoding="utf-8"):
        m0 = re.match(r'^- title:\s*(.+)$', ln)
        m0i = re.match(r'^\s+- title:\s*(.+)$', ln)
        ml = re.match(r'^\s+- local:\s*"?([^"\s]+)"?', ln)
        if m0:
            flush()
            cur = {"title": m0.group(1).strip(), "lessons": []}
            units.append(cur)
        elif m0i and cur is not None:
            flush()
            last_t = m0i.group(1).strip()
        elif ml and cur is not None:
            if last_l:  # previous local had no title before it
                flush()
            last_l = ml.group(1).strip()
    flush()
    return units

def title_from_file(base, local):
    for ext in (".mdx", ".md", ".ipynb", ""):
        p = os.path.join(base, local + ext)
        if os.path.exists(p):
            head = read(p, 2500)
            m = re.search(r'^\s*title:\s*["\']?(.+?)["\']?\s*$', head, re.M)
            if m: return m.group(1).strip().strip('"').strip("'")
            m = re.search(r'^#\s+(.+)$', head, re.M)
            if m: return m.group(1).strip()
    return None

master = {}

# --- course (LLM) + audio: chapters/en ---
for repo, base in [("course", "chapters/en"), ("audio-transformers-course", "chapters/en")]:
    units = parse_simple_toctree(os.path.join(R, repo, base, "_toctree.yml"))
    for u in units:
        for ls in u["lessons"]:
            if not ls["title"] or ls["title"] == ls["local"]:
                ls["title"] = title_from_file(os.path.join(R, repo, base), ls["local"]) or ls["local"]
    master[repo] = units
    print(f"== {repo}: {len(units)} units, {sum(len(u['lessons']) for u in units)} lessons")

# --- computer-vision ---
units = parse_simple_toctree(os.path.join(R, "computer-vision-course", "chapters/en", "_toctree.yml"))
for u in units:
    for ls in u["lessons"]:
        if not ls["title"] or ls["title"] == ls["local"]:
            ls["title"] = title_from_file(os.path.join(R, "computer-vision-course", "chapters/en"), ls["local"]) or ls["local"]
master["computer-vision-course"] = units
print(f"== computer-vision-course: {len(units)} units, {sum(len(u['lessons']) for u in units)} lessons")

# --- diffusion: use newlocal for HF learn urls ---
units = parse_simple_toctree(os.path.join(R, "diffusion-models-class", "_toctree.yml"))
master["diffusion-models-class"] = units
print(f"== diffusion: {len(units)} units, {sum(len(u['lessons']) for u in units)} lessons")

# --- cookbook: nested categories ---
def parse_cookbook(path):
    cats, cur, curlesson = [], None, None
    for ln in open(path, encoding="utf-8"):
        mt = re.match(r'^\s+- title:\s*(.+)$', ln)
        ml = re.match(r'^\s+- local:\s*(.+)$', ln)
        if mt:
            t = mt.group(1).strip()
            curlesson = {"local": None, "title": t}
        elif ml and curlesson is not None:
            curlesson["local"] = ml.group(1).strip()
            if cur: cur["lessons"].append(curlesson)
            curlesson = None
        # category level: 4-space indent under top
        mc = re.match(r'^    - title:\s*(.+)$', ln)
        if mc:
            cur = {"title": mc.group(1).strip(), "lessons": []}
            cats.append(cur)
    return cats
cats = parse_cookbook(os.path.join(R, "cookbook/notebooks/en/_toctree.yml"))
master["cookbook"] = cats
print(f"== cookbook: {len(cats)} categories, {sum(len(c['lessons']) for c in cats)} recipes")

# --- merge with toctrees.json from previous step ---
with open("/tmp/hf-courses/toctrees.json") as f:
    prev = json.load(f)
for k, v in prev.items():
    master[k] = [{"title": u["title"], "lessons": u["lessons"]} for u in v]

with open("/tmp/hf-courses/master.json", "w") as f:
    json.dump(master, f, indent=1, ensure_ascii=False)

# summary
total_l = 0
for k, v in master.items():
    n = sum(len(u["lessons"]) for u in v)
    total_l += n
    print(f"  {k}: {len(v)} units/chapters, {n} lessons")
print(f"TOTAL lessons: {total_l}")
