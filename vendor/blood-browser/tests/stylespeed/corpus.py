"""Private, offline selection for the stage probe. Never fetch missing resources."""
import argparse
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
from urllib.parse import urljoin

LIMIT = 8 << 20


def body(root, key):
    if not re.fullmatch('[a-f0-9]{64}', key):
        raise ValueError('bad body key')
    file = root / 'bytes' / key
    if not file.is_file() or file.stat().st_size > LIMIT:
        return None
    return file.read_bytes()


class Embed(HTMLParser):
    def __init__(self, src, lookup):
        super().__init__()
        self.lookup = lookup
        self.src = src
        self.starts = [0] + [m.end() for m in re.finditer('\n', src)]
        self.edits = []
        self.remaining = 16 << 20

    def handle_starttag(self, tag, attrs):
        if tag != 'link':
            return
        a = dict(attrs)
        if 'stylesheet' not in (a.get('rel') or '').lower().split() or not a.get('href') or 'disabled' in a:
            return
        css = self.lookup(a['href'])
        if not css or len(css) > self.remaining:
            return
        self.remaining -= len(css)
        css = css.decode('utf-8', errors='replace')
        if a.get('media'):
            css = '@media ' + a['media'] + '{' + css + '}'
        row, col = self.getpos()
        i = self.starts[row-1] + col
        self.edits.append((i, i + len(self.get_starttag_text()), '<style>' + css + '</style>'))

    def build(self):
        self.feed(self.src)
        self.close()
        chunks = []
        start = 0
        for i, j, css in self.edits:
            chunks.extend([self.src[start:i], css])
            start = j
        chunks.append(self.src[start:])
        return ''.join(chunks).encode()


def installed(root):
    # Largest distinct document per package first, then second-largest, etc.
    groups, seen = {}, set()
    for path in sorted(root.rglob('*.html')):
        if path.is_symlink() or not 16384 <= path.stat().st_size <= 1200000:
            continue
        key = hashlib.sha256(path.read_bytes()).digest()
        if key in seen:
            continue
        seen.add(key)
        groups.setdefault(path.relative_to(root).parts[0], []).append(path)
    ordered = []
    for group in groups.values():
        for i, path in enumerate(sorted(group, key=lambda p: -p.stat().st_size)):
            ordered.append((i, path))
    for _, path in sorted(ordered):
        def read(name):
            f = (path.parent / name).resolve()
            if f.is_relative_to(root) and f.suffix == '.css' and f.is_file() and f.stat().st_size <= LIMIT:
                return f.read_bytes()
        yield Embed(path.read_text(errors='replace'), read).build()


def recorded(root):
    for path in sorted((root / 'pages').glob('*/index.json')):
        if not path.is_file():
            continue
        index = json.loads(path.read_text())
        url = index.get('document')
        urls = {r['url']:r['body'] for r in index['resources'] if r['status'] == 200}
        if not url or url not in urls:
            continue
        data = body(root, urls[url])
        if not data:
            continue

        def read(name):
            key = urls.get(urljoin(url, name).split('#')[0])
            return body(root, key) if key else None
        yield Embed(data.decode('utf-8', errors='replace'), read).build()


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument('source', choices=['sites','docs'])
    parser.add_argument('root', type=Path)
    parser.add_argument('dest', type=Path)
    parser.add_argument('--count', type=int, default=30)
    a = parser.parse_args()
    if a.dest.resolve().is_relative_to(Path(__file__).resolve().parents[2]):
        raise SystemExit('Store the corpus outside the checkout')
    a.dest.mkdir(exist_ok=False, parents=True)
    pages = installed(a.root.resolve()) if a.source == 'docs' else recorded(a.root)
    n = 0
    for data in pages:
        n += 1
        (a.dest / f'{n:03}.html').write_bytes(data)
        if n == a.count:
            break
    print(a.source, n, 'offline inputs')
    if n != a.count:
        raise SystemExit('Insufficient recorded documents')


if __name__ == '__main__':
    main()
