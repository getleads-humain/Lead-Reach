#!/usr/bin/env python3
"""Manuscript fact verification: recompute every headline metric from primary sources.
Outputs scripts/manuscript-data.json + a printed summary. READ-ONLY."""
import json, os, re, subprocess
from collections import defaultdict

R = "/home/z/my-project"
out = {}

# ---------- 1. Knowledge corpus ----------
md_files = []
for root, dirs, files in os.walk(os.path.join(R, "knowledge")):
    for f in files:
        if f.endswith(".md"):
            md_files.append(os.path.join(root, f))

cat_counts, cat_stamped, cat_words = defaultdict(int), defaultdict(int), defaultdict(int)
total_words, stamped = 0, 0
for p in sorted(md_files):
    rel = os.path.relpath(p, os.path.join(R, "knowledge"))
    cat = rel.split(os.sep)[0] if os.sep in rel else "(root)"
    cat_counts[cat] += 1
    with open(p, encoding="utf-8", errors="ignore") as fh:
        text = fh.read()
    w = len(text.split())
    total_words += w
    cat_words[cat] += w
    if "MNEMOSYNE auto-pilot refresh" in text[:2500]:
        stamped += 1
        cat_stamped[cat] += 1

cats_sorted = sorted(cat_counts.items(), key=lambda kv: -kv[1])
out["kb"] = {
    "total_md": len(md_files),
    "category_dirs": len([k for k in cat_counts if k != "(root)"]),
    "total_words": total_words,
    "stamped_total": stamped,
    "stamped_pct": round(100.0 * stamped / len(md_files), 1),
    "categories": {k: v for k, v in cats_sorted},
    "stamped_per_category": dict(sorted(cat_stamped.items())),
    "words_per_category": dict(sorted(cat_words.items())),
}

# ---------- 2. Steward ledger ----------
runs = []
with open(os.path.join(R, ".knowledge-steward", "runs.jsonl")) as fh:
    for line in fh:
        line = line.strip()
        if line:
            try:
                runs.append(json.loads(line))
            except json.JSONDecodeError:
                pass

tot = {"runs": len(runs), "ok": 0, "blocked": 0, "failed": 0, "other": 0,
       "docsRefreshed": 0, "docsAuthored": 0, "wordsAdded": 0, "sectionsAdded": 0,
       "sourcesCited": 0, "durationMs": 0}
by_trigger = defaultdict(lambda: {"runs": 0, "docs": 0, "words": 0, "sources": 0})
series, cum = [], {"words": 0, "sources": 0, "docs": 0}
engines, modes = defaultdict(int), defaultdict(int)
started, ended = None, None
for r in runs:
    ran, ok, blocked = r.get("ran"), r.get("ok"), r.get("blocked")
    if blocked:
        tot["blocked"] += 1
    elif ran and ok is False:
        tot["failed"] += 1
    elif ran and ok:
        tot["ok"] += 1
    else:
        tot["other"] += 1
    if ran and not blocked:
        tot["docsRefreshed"] += r.get("docsRefreshed", 0) or 0
        tot["docsAuthored"] += r.get("docsAuthored", 0) or 0
        tot["wordsAdded"] += r.get("wordsAdded", 0) or 0
        tot["sectionsAdded"] += r.get("sectionsAdded", 0) or 0
        tot["sourcesCited"] += r.get("sourcesCited", 0) or 0
        tot["durationMs"] += r.get("durationMs", 0) or 0
        t = r.get("trigger", "?")
        by_trigger[t]["runs"] += 1
        by_trigger[t]["docs"] += r.get("docsRefreshed", 0) or 0
        by_trigger[t]["words"] += r.get("wordsAdded", 0) or 0
        by_trigger[t]["sources"] += r.get("sourcesCited", 0) or 0
        for d in r.get("docUpdates", []) or []:
            engines[d.get("engine", "?")] += 1
            modes[d.get("mode", "?")] += 1
        cum["words"] += r.get("wordsAdded", 0) or 0
        cum["sources"] += r.get("sourcesCited", 0) or 0
        cum["docs"] += r.get("docsRefreshed", 0) or 0
        series.append({"i": len(series) + 1, "startedAt": r.get("startedAt"),
                       "trigger": t, "docs": r.get("docsRefreshed", 0) or 0,
                       "cumWords": cum["words"], "cumSources": cum["sources"],
                       "words": r.get("wordsAdded", 0) or 0})
    ts = r.get("startedAt")
    if ts:
        started = ts if started is None or ts < started else started
        ended = ts if ended is None or ts > ended else ended

durs = [r.get("durationMs", 0) or 0 for r in runs if r.get("ran") and not r.get("blocked") and r.get("ok")]
out["steward"] = {
    **tot,
    "total_hours": round(tot["durationMs"] / 3600000.0, 2),
    "mean_run_seconds": round(sum(durs) / len(durs), 1) if durs else 0,
    "max_run_seconds": round(max(durs) / 1000.0, 1) if durs else 0,
    "first_run": started, "last_run": ended,
    "by_trigger": {k: dict(v) for k, v in sorted(by_trigger.items())},
    "engines": dict(engines), "modes": dict(modes),
    "next_run_at": runs[-1].get("nextRunAt") if runs else None,
}
out["run_series"] = series

# ---------- 3. doc-state ----------
with open(os.path.join(R, ".knowledge-steward", "doc-state.json")) as fh:
    ds = json.load(fh)
out["doc_state"] = {
    "tracked": len(ds),
    "sum_times_refreshed": sum(v.get("timesRefreshed", 0) for v in ds.values()),
    "sum_cum_words": sum(v.get("cumulativeWordsDelta", 0) for v in ds.values()),
}

# ---------- 4. Prisma models ----------
schema = open(os.path.join(R, "prisma", "schema.prisma"), encoding="utf-8", errors="ignore").read()
models = re.findall(r"^model\s+(\w+)", schema, re.M)
out["prisma"] = {"models": len(models), "names": models}

# ---------- 5. App inventory ----------
pages, routes = [], []
for root, dirs, files in os.walk(os.path.join(R, "src", "app")):
    for f in files:
        if f == "page.tsx":
            pages.append(os.path.join(root, f))
        elif f == "route.ts":
            routes.append(os.path.join(root, f))
out["app"] = {"pages": len(pages), "api_routes": len(routes)}

# ---------- 6. Workforce agents ----------
defs = open(os.path.join(R, "src", "lib", "workforce", "definitions.ts"), encoding="utf-8", errors="ignore").read()
slugs = re.findall(r"slug:\s*['\"]([a-z0-9-]+)['\"]", defs)
out["workforce_defs"] = {"count": len(set(slugs)), "slugs": sorted(set(slugs))}

snap = json.load(open(os.path.join(R, "scripts", "workforce-snapshot.json")))
agents = snap.get("agents", [])
out["snapshot"] = {
    "exportedAt": snap.get("exportedAt"),
    "agents": len(agents),
    "completed": sum(a.get("tasksCompleted", 0) for a in agents),
    "failed": sum(a.get("tasksFailed", 0) for a in agents),
    "min_health": min(a.get("healthScore", 0) for a in agents) if agents else None,
    "per_agent": {a.get("slug"): [a.get("healthScore"), a.get("tasksCompleted"), a.get("tasksFailed")] for a in agents},
    "documents": len(snap.get("documents", [])),
    "logs": len(snap.get("logs", [])),
}

# ---------- 7. CI baselines ----------
out["baselines"] = json.load(open(os.path.join(R, ".github", "baselines.json")))

# ---------- 8. Subcategory manifest ----------
sub = open(os.path.join(R, "src", "lib", "knowledge", "subcategories.ts"), encoding="utf-8", errors="ignore").read()
cats = re.findall(r"([a-zA-Z-]+):\s*\[([^\]]*)\]", sub)
sub_counts = {c: len(re.findall(r"['\"]", items)) // 2 for c, items in cats}
out["subcategories"] = {"categories": len(sub_counts), "total": sum(sub_counts.values()),
                        "per_category": sub_counts}

# ---------- 9. Evals ----------
ev = open(os.path.join(R, "src", "lib", "agentic-system", "evals", "eval-datasets.ts"), encoding="utf-8", errors="ignore").read()
sv = open(os.path.join(R, "src", "lib", "agentic-system", "safety", "safety-evals.ts"), encoding="utf-8", errors="ignore").read()
out["evals"] = {"fixtures": len(re.findall(r"id:\s*['\"][a-z]+_0\d+", ev)),
                "safety_tests": len(re.findall(r"id:\s*['\"][a-z]+_0\d+", sv))}

# ---------- 10. LLM models ----------
llm = open(os.path.join(R, "src", "lib", "llm.ts"), encoding="utf-8", errors="ignore").read()
emb = open(os.path.join(R, "src", "lib", "knowledge", "embeddings.ts"), encoding="utf-8", errors="ignore").read()
out["llm"] = {
    "primary": re.findall(r"MODEL_PRIMARY\s*=\s*['\"]([^'\"]+)", llm),
    "fallback": re.findall(r"MODEL_FALLBACK\s*=\s*['\"]([^'\"]+)", llm),
    "embedding_model": re.findall(r"EMBEDDINGS_MODEL\s*=\s*['\"]([^'\"]+)", emb),
    "embedding_dim": re.findall(r"EMBEDDING_DIM\s*=\s*(\d+)", emb),
}

# ---------- 11. Commits ----------
out["commits"] = int(subprocess.run(["git", "-C", R, "rev-list", "--count", "HEAD"],
                                    capture_output=True, text=True).stdout.strip())

with open(os.path.join(R, "scripts", "manuscript-data.json"), "w") as fh:
    json.dump(out, fh, indent=2)

# ---------- Print summary ----------
print("=" * 64)
print("KNOWLEDGE BASE:", out["kb"]["total_md"], "md files in", out["kb"]["category_dirs"], "category dirs;",
      f"{out['kb']['total_words']:,}", "words; stamped", out["kb"]["stamped_total"], f"({out['kb']['stamped_pct']}%)")
print("Categories:", ", ".join(f"{k}:{v}" for k, v in cats_sorted))
print("-" * 64)
print("STEWARD LEDGER:", json.dumps({k: v for k, v in out["steward"].items() if k not in ("by_trigger", "engines", "modes")}, indent=1))
print("By trigger:", json.dumps(out["steward"]["by_trigger"]))
print("Engines:", out["steward"]["engines"], "Modes:", out["steward"]["modes"])
print("DOC-STATE:", out["doc_state"])
print("-" * 64)
print("PRISMA models:", out["prisma"]["models"], "| pages:", out["app"]["pages"], "| routes:", out["app"]["api_routes"])
print("Workforce defs:", out["workforce_defs"]["count"], "| snapshot agents:", out["snapshot"]["agents"],
      "completed:", out["snapshot"]["completed"], "failed:", out["snapshot"]["failed"],
      "min health:", out["snapshot"]["min_health"], "docs:", out["snapshot"]["documents"])
print("Baselines:", out["baselines"], "| Subcategories:", out["subcategories"]["categories"], "cats /",
      out["subcategories"]["total"], "subs")
print("Evals:", out["evals"], "| LLM:", out["llm"])
print("Commits:", out["commits"])
print("Run series (first 3 + last 3):")
for s in series[:3] + series[-3:]:
    print("  ", s)
