#!/usr/bin/env python3
"""Build a test sink alongside the real parser; compare observable tokens/trees, not diagnostics."""
import argparse
from html.parser import HTMLParser
import ast
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SUITE = ROOT / "third_party/checkouts/html5lib-tests"
HTML = "http://www.w3.org/1999/xhtml"


def edit(file, pattern, replacement):
    new, count = re.subn(pattern, lambda m: m[0] + replacement, file.read_text())
    assert count == 1, (file, pattern)
    file.write_text(new)


def build(tmp, tool="runner"):
    bench = tool != "runner"
    # No test callbacks/branches in production. Instrument the tokenizer/tree boundary
    # only in this throwaway workspace. Bench builds use the untouched package.
    (tmp / "workspace.blood").write_text('Workspace { members: ["pkg/*"], toolchain: "0.0.21" }\n')
    for pkg in ("base", "dom", "html"):
        shutil.copytree(ROOT / "pkg" / pkg, tmp / "pkg" / pkg)
    pkg = tmp / "pkg/html"
    manifest = pkg / "package.blood"
    caps = ".Fs, .Env, .Clock, .Stdio" if bench else ".Stdio"
    manifest.write_text(manifest.read_text().replace("caps: []", f'entry: "html.main", caps: [{caps}]'))
    if not bench:
        edit(pkg / "parser.blood", r"pub struct Parser \{",
             "\n    priv capture: bool = false\n    priv tokens: Vec<Vec<str>> = []")
        for hook, action in {
            "tag": "capture_tag(mut p, doc)",
            "doctype": "capture_doctype(mut p, d)",
            "text": 'p.tokens.push(["Character", base.own(s)])',
            "null": r'p.tokens.push(["Character", "\0"])',
            "comment": 'p.tokens.push(["Comment", base.own(s)])',
            "pi": 'p.tokens.push(["PI", base.own(target), base.own(data)])',
        }.items():
            file = "start" if hook == "tag" else "modes"
            edit(pkg / (file + ".blood"), rf"priv fn on_{hook}\(.*\) \{{",
                 "\n    if p.capture { " + action + "; return }")
    shutil.copy(HERE / (tool + ".blood"), pkg)
    subprocess.run(["blood", "pkg", "lock", "--offline"], cwd=tmp, check=True, timeout=60)
    exe = tmp / "probe"
    subprocess.run(["blood", "build", "html.main", "-o", str(exe)], cwd=tmp, check=True, timeout=180)
    return exe


def unescape(s):
    if not isinstance(s, str):
        return s
    return re.sub(r"\\u([a-fA-F0-9]{4})", lambda m: chr(int(m[1], 16)), s)


class Scripts(HTMLParser):
    def __init__(self):
        super().__init__(); self.items = []; self.current = None
    def handle_starttag(self, tag, attrs):
        if tag.lower() == "script": self.current = []
    def handle_data(self, data):
        if self.current is not None: self.current.append(data)
    def handle_endtag(self, tag):
        if tag.lower() == "script" and self.current is not None:
            self.items.append("".join(self.current)); self.current = None


def instructions(text):
    """Literal JS operations used by scripted fixtures. Never eval fixture code."""
    parser = Scripts(); parser.feed(text)
    for src in parser.items:
        m = re.fullmatch(r"document\.write\((.*)\);?", src, re.S)
        if m:
            parts = re.split(r"""(?<=["'])\s*\+\s*(?=["'])""", m[1])
            value = "".join(ast.literal_eval(p) for p in parts)
            yield [src, "write", value]
            yield from instructions(value)
        m = re.fullmatch(r'document\.getElementById\("([^"]*)"\)\.(\w+)\s*=\s*"([^"]*)";?', src)
        if m:
            yield [src, "id", m[1], "0", m[2], m[3]]
        m = re.fullmatch(r'document\.getElementsByTagName\("(\w+)"\)\[(\d+)\]\.setAttribute\("(\w+)",\s*"([^"]*)"\);?', src)
        if m:
            yield [src, "tag", *m.groups()]

        # A tiny DOM script driver. Resolve variables against live nodes on Script,
        # not against the input or the expected tree.
        for statement in src.split(";"):
            stmt = statement.strip()
            pick = re.fullmatch(r'''(?:var|const|let)\s+(\w+)\s*=\s*document\.querySelector\(["'](\w+)["']\)''', stmt)
            append = re.fullmatch(r"document\.appendChild\((\w+)\)", stmt)
            if pick:
                yield [src, "pick", *pick.groups()]
            elif stmt == "document.documentElement.remove()":
                yield [src, "remove-root"]
            elif append:
                yield [src, "append", append[1]]


def examples(path, group):
    if group == "tokenizer":
        data = json.loads(path.read_bytes())
        for test in data.get("tests", data.get("xmlViolationTests", [])):
            text, output = test["input"], test["output"]
            if test.get("doubleEscaped"):
                text = unescape(text)
                output = [[unescape(x) for x in t] for t in output]
            for state in test.get("initialStates", ["Data state"]):
                yield [[group, text, state, test.get("lastStartTag", "")]], [output]
        return
    if group == "serializer":
        for test in json.loads(path.read_bytes())["tests"]:
            case = [[group]]
            for kind, *args in test["input"]:
                if kind in ("StartTag", "EmptyTag"):
                    ns, name, attrs = args if kind == "StartTag" else [HTML, *args]
                    row = [kind, name, ns or ""]
                    for a in attrs:
                        row.extend([a["name"], a["namespace"] or "", a["value"]])
                elif kind == "EndTag":
                    row = [kind, args[1], args[0] or ""]
                else:
                    row = [kind, *args, "", ""]
                case.append(row)
            yield case, test["expected"]
        return
    encoding = group == "encoding"
    data = path.read_bytes().decode("latin1" if encoding else "utf8")
    for test in re.split("^#data\n", data, flags=re.M)[1:]:
        if encoding:
            text, expected = test.split("\n#encoding\n", 1)
            yield [[group, text, "1" if path.parent.name == "scripted" else "0"], *instructions(text)], [expected.strip().lower()]
            continue
        text, rest = ("\n" + test).split("\n#errors\n", 1)
        text = text.removeprefix("\n")
        flags, dump = rest.split("#document\n", 1)
        dump = dump.split("\n#description\n")[0]
        ctx = re.search("^#document-fragment\n([^\n]+)", flags, re.M)
        context = ctx[1] if ctx else ""
        ns, _, name = context.rpartition(" ")
        for scripting in ("0", "1"):
            if ("#script-on" if scripting == "0" else "#script-off") in flags:
                continue
            case = [[group, text, scripting, name, ns]]
            if path.parent.name == "scripted" or path.name.startswith("scripted_"):
                case.extend(instructions(text))
            yield case, [dump.rstrip("\n") + "\n" if dump.strip() else ""]


def tokens(result):
    actual = []
    for kind, *rest in json.loads(result):
        if kind == "StartTag":
            name, closing, *attrs = rest
            rest = [name, dict(zip(attrs[::2], attrs[1::2]))]
            if closing == "1":
                rest.append(True)
        elif kind == "DOCTYPE":
            rest = [x[1:] if x else None for x in rest[:-1]] + [rest[-1] == "1"]
        elif kind == "Character" and actual and actual[-1][0] == kind:
            actual[-1][1] += rest[0]
            continue
        actual.append([kind, *rest])
    return actual


def run(exe, args):
    index = total = passed = 0
    shard, count = map(int, args.shard.split("/"))
    assert 1 <= shard <= count
    for group in ("tokenizer", "tree-construction", "encoding", "serializer"):
        subtotal = ok = 0
        modes = {"0": [0, 0], "1": [0, 0]}
        ext = "*.test" if group in ("tokenizer", "serializer") else "*.dat"
        folder = SUITE / group
        if args.wpt_trees:
            if group != "tree-construction":
                continue
            folder = args.wpt_trees
        for path in sorted(folder.rglob(ext)):
            label = group + "/" + str(path.relative_to(folder))
            selected = []
            for n, (case, expected) in enumerate(examples(path, group), 1):
                if index % count == shard - 1 and args.filter in label:
                    if group in ("tokenizer", "tree-construction"):
                        case[0].append(str(args.chunk_size))
                    selected.append((n, case, expected))
                index += 1
            if not selected:
                continue
            data = "".join(json.dumps(case) + "\n" for _, case, _ in selected)
            output = subprocess.run([exe], input=data.encode(), stdout=subprocess.PIPE,
                                    check=True, timeout=60).stdout.splitlines()
            assert len(output) == len(selected), label
            hits = 0
            for (n, case, expected), line in zip(selected, output):
                actual = json.loads(line)
                if group == "tokenizer":
                    actual = tokens(actual)
                if group == "tree-construction":
                    score = modes[case[0][2]]
                    score[0] += int(actual in expected)
                    score[1] += 1
                if actual in expected:
                    hits += 1
                elif args.verbose:
                    print(f"{label}:{n} {case!r}\nwant {expected!r}\n got {actual!r}", file=sys.stderr)
            print(f"{label}: {hits}/{len(selected)}", flush=True)
            ok += hits
            subtotal += len(selected)
        for key, (hits, size) in modes.items():
            if size:
                label = "on" if key == "1" else "off"
                print(f"  scripting {label}: {hits}/{size} ({hits/size:.3%})")
        if subtotal:
            print(f"{group}: {ok}/{subtotal} ({ok/subtotal:.3%})")
        total += subtotal
        passed += ok
    if not total:
        raise SystemExit("no cases selected; run tests/html5lib/fetch.sh")
    print(f"TOTAL: {passed}/{total} ({passed/total:.3%})")
    return int(passed != total)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--shard", default="1/1", help="one-based i/n")
    cli.add_argument("--chunk-size", type=int, default=0, help="split tokenizer and document inputs into chunks")
    cli.add_argument("--filter", default="")
    cli.add_argument("--verbose", "-v", action="store_true")
    cli.add_argument("--wpt-trees", type=Path, help="run a local WPT html/syntax/parsing/resources instead")
    tools = cli.add_mutually_exclusive_group()
    tools.add_argument("--bench", nargs="+", type=Path)
    tools.add_argument("--mutate", nargs="+", type=Path)
    args = cli.parse_args()
    if not 0 <= args.chunk_size <= 2**31:
        cli.error("chunk size must be in [0, 2^31]")
    with tempfile.TemporaryDirectory() as name:
        exe = build(Path(name), "bench" if args.bench else "mutate" if args.mutate else "runner")
        if args.bench or args.mutate:
            subprocess.run([exe, *(args.bench or args.mutate)], check=True, timeout=180)
        else:
            sys.exit(run(exe, args))
