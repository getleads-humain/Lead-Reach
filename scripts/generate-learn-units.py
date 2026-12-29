#!/usr/bin/env python3
"""
Generate src/lib/learn/course-units.ts + course-index.ts from the cloned HF
course repos (structure snapshot in /tmp/hf-courses, produced by
extract-hf-yaml.py). Regenerate with:
    python3 scripts/generate-learn-units.py
"""
import json, os, re

SNAPSHOT = "/tmp/hf-courses/master.json"
META_TS = "/home/z/my-project/src/lib/learn/course-meta.ts"
OUT_UNITS = "/home/z/my-project/src/lib/learn/course-units.ts"
OUT_INDEX = "/home/z/my-project/src/lib/learn/course-index.ts"
REPO_DIR = "/tmp/hf-courses"

# slug -> (repo key in master.json, hf course base, GH content path, repo URL)
COURSES = {
    "llm-course": ("course", "https://huggingface.co/learn/llm-course", "chapters/en",
                    "https://github.com/huggingface/course"),
    "agents-course": ("agents-course", "https://huggingface.co/learn/agents-course", "units/en",
                       "https://github.com/huggingface/agents-course"),
    "context-course": ("context-course", "https://huggingface.co/learn/context-course", "units/en",
                       "https://github.com/huggingface/context-course"),
    "training-agents-course": ("training-agents-course", "https://huggingface.co/learn/training-agents-course",
                               "units/en", "https://github.com/huggingface/training-agents-course"),
    "smol-course": ("smol-course", "https://huggingface.co/learn/smol-course", "units/en",
                     "https://github.com/huggingface/smol-course"),
    "deep-rl-course": ("deep-rl-class", "https://huggingface.co/learn/deep-rl-course", "units/en",
                        "https://github.com/huggingface/deep-rl-class"),
    "diffusion-course": ("diffusion-models-class", "https://huggingface.co/learn/diffusion-course", "",
                         "https://github.com/huggingface/diffusion-models-class"),
    "audio-course": ("audio-transformers-course", "https://huggingface.co/learn/audio-course", "chapters/en",
                     "https://github.com/huggingface/audio-transformers-course"),
    "computer-vision-course": ("computer-vision-course", "https://huggingface.co/learn/computer-vision-course",
                               "chapters/en", "https://github.com/huggingface/computer-vision-course"),
    "ml-for-3d-course": ("ml-for-3d-course", "https://huggingface.co/learn/ml-for-3d-course", "units/en",
                         "https://github.com/huggingface/ml-for-3d-course"),
    "robotics-course": ("robotics-course", "https://huggingface.co/learn/robotics-course", "units/en",
                         "https://github.com/huggingface/robotics-course"),
    "ml-games-course": ("making-games-with-ai-course", "https://huggingface.co/learn/ml-games-course", "units/en",
                        "https://github.com/huggingface/making-games-with-ai-course"),
    "ai-cookbook": ("cookbook", "https://huggingface.co/cookbook", "notebooks/en",
                    "https://github.com/huggingface/cookbook"),
}

master = json.load(open(SNAPSHOT, encoding="utf-8"))

# ---------- re-derive cookbook with correct nesting ----------
def cookbook_units():
    import yaml
    data = yaml.safe_load(open(os.path.join(REPO_DIR, "cookbook/notebooks/en/_toctree.yml"), encoding="utf-8"))
    units = []
    for top in data:
        standalone = []
        for sec in top.get("sections") or []:
            if sec.get("sections"):
                lessons = [s for s in sec["sections"] if s.get("local")]
                if lessons:
                    units.append({"title": sec["title"], "lessons": [
                        {"local": s["local"], "title": (s.get("title") or s["local"]).strip()} for s in lessons]})
            elif sec.get("local") and sec["local"] != "index":
                standalone.append(sec)
        if standalone:
            units.append({"title": top["title"], "lessons": [
                {"local": s["local"], "title": (s.get("title") or s["local"]).strip()} for s in standalone]})
    return units

master["cookbook"] = cookbook_units()

# ---------- light meta from course-meta.ts ----------
meta_src = open(META_TS, encoding="utf-8").read()
blocks = re.split(r"\n  \{\n    slug: '", meta_src)[1:]
meta_fields = {}
for b in blocks:
    slug = b.split("',\n")[0]
    def grab(field):
        m = re.search(rf"^\s+{field}: '([^']*)',?$", b, re.M)
        return m.group(1) if m else None
    def grab_raw(field):
        m = re.search(rf"^\s+{field}: (\w+[^,\n]*),?$", b, re.M)
        return m.group(1).strip() if m else None
    meta_fields[slug] = {
        "title": grab("title"), "tagline": grab("tagline"),
        "level": grab("level"), "category": grab("category"), "effort": grab("effort"),
    }
    for k, v in meta_fields[slug].items():
        assert v, f"missing {k} for {slug}"

# ---------- build lesson records ----------
def lesson_kind(local, title):
    l, t = local.lower(), (title or "").lower()
    if "quiz" in l or "assignment" in l or "quiz" in t or "certification" in l or "final project" in t:
        return "quiz"
    if l.startswith("communication/") or t.startswith("live"):
        return "live"
    return "lesson"

def gh_blob(repo_url, repo_dir, gh_path, local):
    for ext in (".mdx", ".md", ".ipynb"):
        rel = os.path.join(gh_path, local + ext)
        if os.path.exists(os.path.join(repo_dir, rel)):
            return f"{repo_url}/blob/main/{rel}"
    return f"{repo_url}/tree/main/{gh_path or '.'}"

units_out, stats, index = {}, {}, []
total_units = total_lessons = 0
for slug, (repo, hf_base, gh_path, repo_url) in COURSES.items():
    repo_dir = os.path.join(REPO_DIR, repo)
    units = []
    n_lessons = 0
    for u in master[repo]:
        lessons = []
        for ls in u["lessons"]:
            local = ls.get("local")
            if not local:
                continue
            frag = ls.get("newlocal") or local           # diffusion uses newlocal for HF urls
            hf_url = hf_base if frag in ("index", "README") else f"{hf_base}/{frag}"
            if repo == "cookbook":
                hf_url = f"{hf_base}/{local}"
            title = (ls.get("title") or frag).strip()
            lessons.append({
                "id": f"{slug}::{local}",
                "title": title,
                "kind": lesson_kind(local, title),
                "hfUrl": hf_url,
                "ghUrl": gh_blob(repo_url, repo_dir, gh_path, local),
            })
            n_lessons += 1
        if lessons:
            units.append({"title": u["title"].strip(), "lessons": lessons})
    units_out[slug] = units
    stats[slug] = {"units": len(units), "lessons": n_lessons}
    total_units += len(units)
    total_lessons += n_lessons
    m = meta_fields[slug]
    index.append({
        "slug": slug, "title": m["title"], "tagline": m["tagline"],
        "level": m["level"], "category": m["category"], "effort": m["effort"],
        "unitCount": len(units), "lessonCount": n_lessons, "hfUrl": hf_base,
    })
    print(f"{slug}: {len(units)} units / {n_lessons} lessons")

HEADER = """/**
 * GENERATED FILE — do not edit by hand.
 * Source: the public Hugging Face course repositories (see
 * scripts/generate-learn-units.py). All course structure and content is
 * created by and credited to Hugging Face (https://huggingface.co).
 * Regenerate with: python3 scripts/generate-learn-units.py
 */
"""

def ts_str(s):
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"

def ts_dump(obj, indent=0):
    """Emit a TypeScript literal (single-quoted strings, 2-space indent)."""
    pad, pad2 = "  " * indent, "  " * (indent + 1)
    if isinstance(obj, dict):
        if not obj:
            return "{}"
        items = [f"{pad2}{ts_str(k)}: {ts_dump(v, indent + 1)}" for k, v in obj.items()]
        return "{\n" + ",\n".join(items) + f"\n{pad}}}"
    if isinstance(obj, list):
        if not obj:
            return "[]"
        items = [f"{pad2}{ts_dump(v, indent + 1)}" for v in obj]
        return "[\n" + ",\n".join(items) + f"\n{pad}]"
    if isinstance(obj, bool):
        return "true" if obj else "false"
    if isinstance(obj, (int, float)):
        return str(obj)
    return ts_str(obj)

with open(OUT_UNITS, "w", encoding="utf-8") as f:
    f.write(HEADER)
    f.write("""
export type LearnLessonKind = 'lesson' | 'quiz' | 'live';

export interface LearnLesson {
  /** Stable id: '<course-slug>::<source path>'. */
  id: string;
  title: string;
  kind: LearnLessonKind;
  /** Canonical lesson page on huggingface.co. */
  hfUrl: string;
  /** Source file in the course's public GitHub repository. */
  ghUrl: string;
}

export interface LearnUnit {
  title: string;
  lessons: LearnLesson[];
}

export const COURSE_UNITS: Record<string, LearnUnit[]> =
""")
    f.write(ts_dump(units_out))
    f.write(";\n")
    # stats block
    f.write("\nexport const COURSE_STATS: Record<string, { units: number; lessons: number }> = ")
    f.write(ts_dump(stats))
    f.write(";\n")

with open(OUT_INDEX, "w", encoding="utf-8") as f:
    f.write(HEADER)
    f.write("""
export interface CourseIndexEntry {
  slug: string;
  title: string;
  tagline: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  category: string;
  effort: string;
  unitCount: number;
  lessonCount: number;
  hfUrl: string;
}

/**
 * Light-weight course index (client-safe — no syllabus payload) for the
 * Learn hub panel and catalog cards. Full unit data lives in
 * course-units.ts (server-side).
 */
export const COURSE_INDEX: CourseIndexEntry[] =
""")
    f.write(ts_dump(index))
    f.write(";\n")
    f.write(f"""
export const LEARN_STATS = {{
  courses: {len(index)},
  units: {total_units},
  lessons: {total_lessons},
}} as const;
""")

print(f"\nTOTAL: {len(index)} courses / {total_units} units / {total_lessons} lessons")
print(f"wrote {OUT_UNITS}\nwrote {OUT_INDEX}")
