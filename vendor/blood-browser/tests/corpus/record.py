"""One-shot, static public snapshots. No browser, cookies or logins.

Sites are visited at the same time, but every host sees one request at a time, at least two
seconds apart, only where its robots.txt allows, whichever page asks for it."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import sys
import threading
import time
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit, urldefrag
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.robotparser import RobotFileParser

ROOT = Path(os.getenv('BB_LAB', Path.home()/'.cache/bb-lab'))/'corpus/recorded'
AGENT = 'BrowserFixtureBot'
MAX = 4 << 20
PER_SITE = 24        # requests for one page and what it needs
PER_SITE_SECONDS = 150
CSS = re.compile(r'''(?:url\(\s*|@import\s+)['"]?([^'")\s]+)''', re.I)


class Direct(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []
        self.styles = set()
        self.base = None

    def handle_starttag(self, name, pairs):
        a = dict(pairs)
        if name == 'img':
            self.urls.append(a.get('src'))
        if name == 'link' and (a.get('rel') or '').lower() == 'stylesheet' and a.get('href'):
            self.urls.append(a['href'])
            self.styles.add(a['href'])
        if name == 'base' and not self.base:
            self.base = a.get('href')
        self.urls.extend(CSS.findall(a.get('style') or ''))


def fetch(url):
    with build_opener(Direct).open(Request(url, headers={'User-Agent': AGENT+'/1.0'}), timeout=15) as r:
        data = r.read(MAX+1)
        if len(data) > MAX or r.status != 200:
            raise ValueError('not a small 200')
        return data, r.headers.get('Content-Type', 'application/octet-stream')


class Host:
    """What one host allows, and when it may be asked again. Shared by all pages that need it."""
    known = {}
    guard = threading.Lock()

    @classmethod
    def of(cls, name):
        with cls.guard:
            return cls.known.setdefault(name, cls(name))

    def __init__(self, name):
        self.name, self.lock, self.next = name, threading.Lock(), 0
        self.robot, self.denied, self.delay = None, [], 2

    def rules(self):
        """Reads robots.txt once. A host whose rules can't be read is left alone."""
        self.robot = RobotFileParser()
        self.robot.disallow_all = True
        try:
            body, mime = fetch('https://'+self.name+'/robots.txt')
            if 'text/plain' not in mime:
                raise ValueError('unknown robots format')
            text = body.decode('utf-8-sig')
        except HTTPError as e:
            if e.code not in (404, 410):
                return
            text = ''
        except (OSError, ValueError):
            return
        self.robot.disallow_all = False
        self.robot.parse(text.splitlines())
        # Also reject wildcard disallows (not handled by urllib) conservatively.
        self.denied = [re.compile('^'+re.escape(s.rstrip('$')).replace(r'\*', '.*'))
                       for s in re.findall(r'(?im)^\s*disallow:[ \t]*([^#\s]+)', text) if '*' in s or '$' in s]
        self.delay = max(2, self.robot.crawl_delay(AGENT) or 0)
        rate = self.robot.request_rate(AGENT)
        if rate:
            self.delay = max(self.delay, rate.seconds / rate.requests)

    def get(self, url, until):
        with self.lock:
            if self.robot is None:
                self.rules()
                self.next = time.monotonic()+self.delay
            parts = urlsplit(url)
            path = parts.path+('?'+parts.query if parts.query else '')
            if not self.robot.can_fetch(AGENT, url) or any(r.match(path) for r in self.denied):
                raise ValueError('robots')
            wait = self.next-time.monotonic()
            if time.monotonic()+max(wait, 0) > until:
                raise ValueError('no time left')
            time.sleep(max(wait, 0))
            try:
                return fetch(url)
            finally:
                self.next = time.monotonic()+self.delay


def host_of(url):
    parts = urlsplit(url)
    return parts.netloc if parts.scheme == 'https' and re.fullmatch('[a-z0-9.-]+', parts.netloc) else None


def record(url, site):
    site.mkdir(parents=True, exist_ok=True)
    until = time.monotonic()+PER_SITE_SECONDS
    for hop in range(3):
        try:
            data, mime = Host.of(host_of(url)).get(url, until)
            break
        except HTTPError as e:
            target = urljoin(url, e.headers.get('Location') or '')
            if e.code not in (301, 302, 303, 307, 308) or hop == 2 or not host_of(target):
                raise
            url = urldefrag(target)[0]
    if not mime.startswith('text/html'):
        raise ValueError('not HTML')
    saved = []

    def save(u, data, mime):
        key = hashlib.sha256(data).hexdigest()
        (site/key).write_bytes(data)
        saved.append(dict(url=u, type=mime, body=key, status=200))

    save(url, data, mime)
    text = data.decode('latin1')
    parser = Resources()
    parser.feed(text)
    base = urljoin(url, parser.base or '')
    links = [(base, link) for link in parser.urls if link]
    for style in re.findall(r'<style[^>]*>(.*?)</style>', text, re.S | re.I):
        links.extend((base, link) for link in CSS.findall(style))
    # Styles first: they decide what the page looks like, and name fonts and images of their own.
    links.sort(key=lambda x: x[1] not in parser.styles)
    visited = {url}
    while links and len(visited) < PER_SITE:
        origin, link = links.pop(0)
        if not link or link.startswith(('#', 'data:')):
            continue
        try:
            u = urldefrag(urljoin(origin, link.strip()))[0]
            if u in visited or not host_of(u):
                continue
            visited.add(u)
            data, mime = Host.of(host_of(u)).get(u, until)
        except (OSError, ValueError):
            continue
        if mime.startswith('text/css'):
            links[:0] = [(u, x) for x in CSS.findall(data.decode('latin1'))]
        elif not mime.startswith(('image/', 'font/', 'application/font', 'application/x-font', 'application/octet-stream')):
            continue
        save(u, data, mime)
    (site/'index.json').write_text(json.dumps(dict(page=url, resources=saved)))


def visit(url):
    host = urlsplit(url).hostname
    site = ROOT/host
    if site.exists():  # presence, even partial, prevents another visit
        return
    try:
        record(url, site)
        print(host, 'saved', file=sys.stderr)
    except (OSError, ValueError) as e:
        print(host, 'skip:', str(e)[:100], file=sys.stderr)


def main():
    urls = Path(__file__).with_name('urls.txt').read_text().split()
    ROOT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(150) as pool:
        list(pool.map(visit, urls))
    pages = []
    for url in urls:
        host = urlsplit(url).hostname
        index = ROOT/host/'index.json'
        if index.is_file():
            page = urlsplit(json.loads(index.read_text()).get('page', url))
            pages.append(dict(id='recorded/'+host, category='recorded', host=page.hostname,
                              path=page.path+('?'+page.query if page.query else ''), width=1024, height=768, shot='full',
                              hash=hashlib.sha256(index.read_bytes()).hexdigest()))
    (ROOT/'index.json').write_text(json.dumps(dict(pages=pages)))
    print(len(pages), 'of', len(urls), 'pages recorded')
    if not pages:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
