"""Whole-page offline replay using the sites worker's release siteprobe."""
import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re
from statistics import median
import subprocess
import tempfile
import time

here = Path(__file__).resolve().parent
repo = here.parents[1]
lab = Path(os.environ.get("BB_LAB", Path.home()/".cache/bb-lab")) / "sites"


def fixtures(root):
    # Same URLs on both sides. No fallback to a network, even on an error.
    import run
    run.fetch(False)
    (root/"bytes").mkdir()
    pages = []
    for name in ("react", "vue", "jquery", "lodash", "rows"):
        base = "https://example.test/"
        entries = []

        def add(url, text, mime):
            data = text.encode()
            sha = hashlib.sha256(data).hexdigest()
            (root/"bytes"/sha).write_bytes(data)
            entries.append(dict(url=base+url, headers=[dict(name="content-type", value=mime)],
                                status=200, body=sha))
        if name == "rows":
            html = (repo/"tests/bench/rows.html").read_text()
            html += "<p id=ok></p><script>document.getElementById('ok').textContent='nodes:'+result.nodes</script>"
            expected = "nodes:80007"  # the parser-created script is an element too
        else:
            html = ('<!doctype html><meta charset=utf-8><style>body{font:16px sans-serif}'
                    'li{padding:3px;color:#152744}</style><div id=root></div>')
            for lib in ([name, "react-dom"] if name == "react" else [name]):
                add(lib+".js", run.fixture(lib).read_text(), "text/javascript")
                html += '<script src="/'+lib+'.js"></script>'
            # Use actual document methods. No JS DOM shim.
            src = """var root=document.getElementById('root');
function list(h){var rows=[];for(var i=0;i<100;i++)rows.push(h('li',{key:i},'row '+i));return h('ul',null,rows)}
function checkList(){if(root.firstChild.childNodes.length!==100)throw Error('short list')}
"""
            src += (here/"render"/(name+".js")).read_text()
            add("mount.js",src,"text/javascript")
            html += '<script src="/mount.js"></script>'
            expected = "row 99"
        add("",html,"text/html; charset=utf-8")
        pages.append((name, dict(url=base, resources=entries), expected))
    return pages


def recordings(root, limit):
    # Select from the same 200 documents as compare.mjs. Sort by bytes
    # of archived external scripts, not by success on the current engine.
    choices = []
    for path in sorted((root/"pages").glob("*/index.json")):
        data = json.loads(path.read_text())
        if not data.get("document"):
            continue
        size = 0
        resources = []
        for e in data["resources"]:
            digest = e["body"]
            if not re.fullmatch("[a-f0-9]{64}", digest):
                raise ValueError("invalid digest")
            if e.get("kind","").lower() == "script":
                size += (root/"bytes"/digest).stat().st_size
            resources.append({k:e[k] for k in ("url","status","headers","body")})
        if size:
            choices.append((size,dict(url=data["url"],resources=resources)))
    choices.sort(key=lambda t: -t[0])
    if not choices:
        raise SystemExit("No script archives here. Supply --root or use --fixtures; never fetch misses.")
    return [(f"archive-{i+1}",data,None) for i,(_,data) in enumerate(choices[:limit])]


def replay(exe, root, tmp, prof):
    env = os.environ.copy()
    samples = tmp/"profile"
    if prof:
        samples.unlink(missing_ok=True)
        env.update(LD_PRELOAD=str(prof.resolve()), PROF_TOP="100", PROF_OUT=str(samples))
    start = time.perf_counter_ns()
    proc = subprocess.run([exe, root, tmp/"manifest.json", tmp/"screen.png"],
                          timeout=18, capture_output=True, env=env)
    wall = (time.perf_counter_ns()-start)/1e6
    if proc.returncode:
        raise ValueError("siteprobe exit "+str(proc.returncode))
    row = json.loads(proc.stdout)
    if row["failure"] or row["timeout"]:
        raise ValueError("load or capture failed")
    stages = Counter()
    for k,v in zip(row["stages"],row["us"]):
        stages[k] += v/1000
    hot = Counter()
    if prof:
        for line in samples.read_text().splitlines():
            match = re.match(r'\s*[.0-9]+%\s+(\d+)\s+(\S+)',line)
            if match:
                symbol = match[2].split('$')
                if len(symbol)>2 and symbol[0]=="blood":
                    hot[symbol[1]] += int(match[1])
    return row,wall,stages,hot


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bin",type=Path,required=True)
    parser.add_argument("--root",type=Path,default=lab)
    parser.add_argument("--init",type=Path,required=True,help="sites worker init.js")
    parser.add_argument("--fixtures",action="store_true")
    parser.add_argument("--limit",type=int,default=10)
    parser.add_argument("-n",type=int,default=3)
    parser.add_argument("--profile",type=Path,help="libprof.so (extra, untimed runs)")
    args=parser.parse_args()
    if min(args.limit,args.n)<1:
        parser.error("positive sample count and limit required")
    fonts = sorted(str(path) for directory in ("/usr/share/fonts","/usr/local/share/fonts")
                   for path in Path(directory).rglob("*")
                   if path.is_file() and path.suffix.lower() in (".ttf",".otf",".ttc",".woff",".woff2"))
    failed = False
    with tempfile.TemporaryDirectory() as d:
        tmp=Path(d)
        if args.fixtures:
            pages=fixtures(tmp)
        else:
            pages=recordings(args.root.resolve(),args.limit)
            # siteprobe can write a font index. Keep it disposable; do
            # not overwrite anything in the recording worker's cache.
            (tmp/"bytes").symlink_to(args.root.resolve()/"bytes",target_is_directory=True)
        print("case\twall_ms\tmisses\terrors\tnotes\tstages_ms\tself_samples")
        for name,data,expected in pages:
            try:
                data.update(init=args.init.read_text(),fonts=fonts)
                (tmp/"manifest.json").write_text(json.dumps(data))
                wall,stages,counts,hot=[],[],[],Counter()
                for i in range(args.n*(2 if args.profile else 1)):
                    profiling = i>=args.n
                    r,t,s,h=replay(args.bin.resolve(),tmp,tmp,args.profile if profiling else None)
                    if expected and (expected not in r["text"] or r["errors"] or r["missing"]):
                        raise ValueError("fixture content, script or request failure")
                    if profiling:
                        hot.update(h)
                    else:
                        wall.append(t)
                        stages.append(s)
                        counts.append([len(r[k]) for k in ("missing","errors","notes")])
                summary={k:round(median(s[k] for s in stages),3) for k in sorted(set().union(*stages))}
                print(name,round(median(wall),3),*map(max,zip(*counts)),json.dumps(summary),
                      json.dumps(dict(hot.most_common(12))),sep="\t",flush=True)
            except (ValueError, KeyError, OSError, subprocess.TimeoutExpired) as e:
                # The archive's paths, text and URLs must stay private.
                print(name,"FAIL",type(e).__name__,sep="\t",flush=True)
                failed=True
    return int(failed)


if __name__=="__main__":
    raise SystemExit(main())
