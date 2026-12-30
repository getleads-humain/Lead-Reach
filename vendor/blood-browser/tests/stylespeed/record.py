"""One-time capture for offline style benchmarks. No JS, subframes or image downloads."""
import hashlib
from pathlib import Path
import subprocess
import sys
from urllib.parse import urljoin, urlsplit

from bs4 import BeautifulSoup

root = Path(sys.argv[1])
raw = root / 'raw'
raw.mkdir(exist_ok=True, parents=True)
pages = {
    'wiki': 'https://en.wikipedia.org/wiki/Blood',
    'news': 'https://news.ycombinator.com/',
    'mdn': 'https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/display',
    'tailwind': 'https://tailwindcss.com/docs/display',
    'github': 'https://github.com/python/cpython',
}


def get(url):
    path = raw / hashlib.sha256(url.encode()).hexdigest()
    if not path.exists():
        data = subprocess.check_output(['curl', '--max-time', '25', '--compressed', '-fsSL',
                                        '--proto', '=https', url])
        path.write_bytes(data)
    return path.read_text(errors='replace')


for name, url in pages.items():
    path = root / (name + '.html')
    if path.exists():
        continue
    try:
        soup = BeautifulSoup(get(url), 'html.parser')
    except subprocess.CalledProcessError:
        print('missing', name)
        continue
    for node in soup.select('iframe,script,object,embed,base,meta[http-equiv]'):
        node.decompose()
    count = 0
    for link in soup.find_all('link'):
        if 'stylesheet' in link.get('rel', []) and link.has_attr('href') and count < 5:
            src = urljoin(url, link['href'])
            if name == 'github' and not src.rsplit('/', 1)[-1].startswith(('light-', 'global-', 'github-', 'repository-', 'primer-primitives-')):
                link.decompose()
                continue
            if urlsplit(src).hostname in (urlsplit(url).hostname, 'github.githubassets.com'):
                count += 1
                try:
                    css = get(src)
                    print(name, len(css), src[:80])
                    tag = soup.new_tag('style')
                    media = link.get('media')
                    tag.string = ('@media ' + media + '{' + css + '}') if media else css
                    link.replace_with(tag)
                    continue
                except subprocess.CalledProcessError:
                    print('missing CSS', name, src[:80])
        link.decompose()
    path.write_text(str(soup))
    print(name, path.stat().st_size)

table = root / 'table.html'
if not table.exists():
    table.write_text('<!doctype html><style>td{padding:3px 6px}tr:nth-child(even){background:#ddd}</style><table>'
                     + ''.join(f'<tr><td>{i}</td><td>Order number {i}</td><td>Pending</td></tr>'
                               for i in range(10000)) + '</table>')
