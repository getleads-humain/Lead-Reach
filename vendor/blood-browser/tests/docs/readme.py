"""Inside the clean container of tests/docs/readme: run the README's commands as they are written and look at what they made."""
import json, os, re, signal, struct, subprocess, time
from http.client import HTTPConnection
from pathlib import Path

text = Path('/README.md').read_text()
# Commands in running text and in the table count as well: each has to be used below.
inline = {c: False for c in re.findall(r'`((?:blood-browser|npm|npx|node|python3|venv/bin|gh|docker|curl|\./install\.sh)\b[^`\n]* [^`\n]*)`', re.sub(r'^```.*?^```$', '', text, flags=re.M | re.S))}
blocks, heading = [], ''
for part in re.finditer(r'^(#+ [^\n]*)$|^```(\w+)\n(.*?)^```$', text, re.M | re.S):
    if part[1]: heading = part[1].lstrip('# ')
    else: blocks.append({'at': heading, 'lang': part[2], 'code': part[3], 'used': False})
home = Path.home()
SAYS = 'documentation examples'


def take(at, lang='sh'):
    """The next unused block under a heading."""
    found = next(b for b in blocks if b['at'] == at and b['lang'] == lang and not b['used'])
    found['used'] = True
    return found['code']


def said(command):
    """A command from running text or the table, as it stands there."""
    assert command in inline, (command, list(inline))
    inline[command] = True
    return command


def run(code, cwd=home, seconds=600, answer=None):
    # A login shell each time: "open a new terminal" has to be enough to find the program.
    r = subprocess.run(['bash', '-lec', code], cwd=cwd, text=True, capture_output=True, timeout=seconds, input=answer)
    assert r.returncode == 0, f'exit {r.returncode}\n{code}\n{r.stdout[-1500:]}\n{r.stderr[-1500:]}'
    return r.stdout


def png(path, width=(1280, 800), least=600):  # Puppeteer sets 800 by 600 itself
    data = Path(path).read_bytes()
    w, h = struct.unpack('>II', data[16:24])
    assert data[:8] == b'\x89PNG\r\n\x1a\n' and w in width and h >= least and len(data) > 3000, (path, w, h, len(data))
    Path(path).unlink()


def answers(port, path, token=''):
    try:
        c = HTTPConnection('127.0.0.1', port, timeout=2)
        c.request('GET', path, headers={'Authorization': 'Bearer ' + token} if token else {})
        return c.getresponse().status
    except OSError:
        return 0


def wait(port, path, token='', seconds=300, server=None):
    until = time.monotonic() + seconds
    while answers(port, path, token) != 200:
        assert time.monotonic() < until and (server is None or server.poll() is None), f'nothing answers on {port}{path}'
        time.sleep(.2)


class Server:
    """A block whose last line keeps running, stopped as with Ctrl+C."""
    def __init__(self, code, path, token='', cwd=home):
        self.p = subprocess.Popen(['bash', '-lec', code], cwd=cwd, start_new_session=True)
        wait(9222, path, token, server=self.p)

    def stop(self):
        os.killpg(self.p.pid, signal.SIGINT)
        self.p.wait(20)
        assert answers(9222, '/') == 0


def ok(what): print('ok', what, flush=True)


if os.environ['PART'] == 'build':
    run('sudo apt-get update')
    print(run(take('Build from source'), seconds=3600, answer='y\n').strip()[-300:])  # y: apt asks
    assert '<title>Example Domain</title>' in run('blood-browser html example.com')
    ok('build from source')
    if os.environ.get('UNIT_TESTS'):
        print(run('"$HOME/.blood/bin/blood" test', home / 'blood-browser', seconds=3600).strip()[-400:])
        ok('the unit tests, with the fonts the README names')
    raise SystemExit

assert answers(9222, '/') == 0 and answers(9223, '/') == 0, 'something listens on 9222 or 9223 already'
npx = run(take('Quickstart'))  # the published npm package: true from launch on
assert '<title>Example Domain</title>' in npx and SAYS in npx, npx[:500]
ok('npx, with nothing installed')
public = take('Quickstart')
assert public.strip() == 'curl -fsSL https://raw.githubusercontent.com/context-dot-dev/blood-browser/main/install.sh | sh'
print(run(public).strip()[-600:])
print(run('blood-browser version').strip())
ok('install')
page = run(take('Quickstart'))
assert page.startswith('<!DOCTYPE html>') and '<title>Example Domain</title>' in page and SAYS in page, page[:500]
run(take('Quickstart'))
png(home / 'page.png')
ok('first HTML, first screenshot')

# The table: every row is run, and what it prints or saves is looked at.
table = dict(re.findall(r'^\| ([^|]+) \| `(blood-browser [^`]+)` \|$', text.split('\n## Commands\n')[1].split('\n## ')[0], re.M))
def row(goal): return run(said(table.pop(goal)))
out = row('Get the HTML')
assert '<title>Example Domain</title>' in out and SAYS in out, out[:500]
out = row('Get clean Markdown')
assert SAYS in out and '<p' not in out and '](https://' in out, out[:500]
assert any(l['url'].startswith('https://') and l['text'] for l in json.loads(row('List the links')))
assert SAYS in json.loads(row('Pull out just the data you want'))['about']
assert json.loads(row('Run JavaScript on the page')) == 'Example Domain'
row('Take a full-page screenshot')
png(home / 'page.png')
row('Save a PDF')
assert (home / 'page.pdf').read_bytes()[:5] == b'%PDF-'
serve = said(table.pop('Start a server for your scripts'))
assert not table, table
assert 'screenshot' in run(said('blood-browser --help'))
ok('the table of commands')

mcp, http = take('Use it with your tools'), take('Use it with your tools')
server = Server(serve, '/ready')
out = run(http)
assert '<title>Example Domain</title>' in out and SAYS in out, out[:500]
server.stop()
ok('HTTP')

# The one-liners: each takes the place of the launch line in a script like the ones people have.
work = home / 'scripts'
work.mkdir()
run('npm install --silent playwright-core puppeteer-core', work)
def client(kind, file, start, code, address=None):
    if address: code = code.replace('http://127.0.0.1:9222', address).replace('browserURL', 'browserWSEndpoint')
    (work / file).write_text(code)
    assert run(start, work).strip() == 'Example Domain'
    png(work / 'page.png')
    ok(kind)

rest = """
const page = await browser.newPage();
await page.goto('https://example.com');
console.log(await page.title());
await page.screenshot({ path: 'page.png' });
await browser.close();
"""
cdp, webdriver = said('blood-browser serve --cdp'), said('blood-browser serve --webdriver')
lines = [take('Use it with your tools', 'js') for _ in range(2)]
server = Server(cdp, '/json/version')
client('one line for Playwright', 'line.mjs', 'node line.mjs', "import { chromium } from 'playwright-core';\n" + lines[0] + rest)
client('one line for Puppeteer', 'line.mjs', 'node line.mjs', "import puppeteer from 'puppeteer-core';\n" + lines[1] + rest)

# The full scripts, in a directory of their own, with the file names and commands of the text.
work = home / 'full'
work.mkdir()
def script(at, lang):
    said_so = re.search(rf'^### {at}\n\nSave it as `(\S+)`, then run (.*)\.$', text, re.M)
    *before, start = [said(c) for c in re.findall('`([^`]+)`', said_so[2])]
    for command in before: run(command, work)
    return at, said_so[1], start, take(at, lang)

playwright, puppeteer = script('Playwright', 'js'), script('Puppeteer', 'js')
client(*playwright)
client(*puppeteer)
server.stop()
server = Server(webdriver, '/status')
selenium = script('Selenium', 'python')
client(*selenium)
(work / 'line.py').write_text('from selenium import webdriver\n' + take('Use it with your tools', 'python') + selenium[3].split('ChromeOptions())\n')[1])
assert run('venv/bin/python line.py', work).strip() == 'Example Domain'
png(work / 'page.png')
server.stop()
ok('one line for Selenium')

run(mcp)
seen = run('claude mcp get blood-browser')
assert 'Connected' in seen, seen
assert 'blood-browser' in run('codex mcp get blood-browser')
ask = [{'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': '2025-06-18', 'capabilities': {}, 'clientInfo': {'name': 'readme', 'version': '1'}}},
       {'jsonrpc': '2.0', 'method': 'notifications/initialized'},
       {'jsonrpc': '2.0', 'id': 2, 'method': 'tools/call', 'params': {'name': 'goto', 'arguments': {'url': 'https://example.com'}}}]
p = subprocess.Popen(['bash', '-lc', 'exec ' + said('blood-browser mcp')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
for line in ask: p.stdin.write(json.dumps(line) + '\n')
p.stdin.flush()
p.stdout.readline()
assert 'Example Domain' in p.stdout.readline()
p.stdin.close(); p.wait(10)
ok('MCP: Claude Code connects, Codex has it, a page opens')

address = re.search(r'`(ws://127\.0\.0\.1:9222/\?token=secret)`', text)[1]
server = Server(take('Docker'), '/json/version', 'secret')  # the first line runs html once, the second serves
assert answers(9222, '/json/version') == 401
for kind, *how in (playwright, puppeteer): client(kind + ' to the container of docker run', *how, address)
server.stop()

# Two pages the README links to carry what it used to show itself: Compose, and the agent's first task.
docs = home / 'blood-browser/apps/web/content/docs'
compose = next(b for b in re.findall(r'^```bash\n(.*?)^```$', (docs / 'server.mdx').read_text(), re.M | re.S) if 'docker compose' in b)
(home / 'blood-browser/.env').write_text('BLOOD_BROWSER_TOKEN=secret\n')
run(compose, home / 'blood-browser')
try:
    wait(9222, '/json/version', 'secret'); wait(9223, '/ready', 'secret')
    for kind, *how in (playwright, puppeteer): client(kind + ' to docker compose', *how, address)
    c = HTTPConnection('127.0.0.1', 9223, timeout=60)
    c.request('POST', '/v1/markdown', json.dumps({'url': 'https://example.com'}), {'Content-Type': 'application/json', 'Authorization': 'Bearer secret'})
    r = c.getresponse()
    assert r.status == 200 and SAYS in r.read().decode()
    ok('HTTP API of docker compose')
finally:
    print(run('docker compose down', home / 'blood-browser').strip())
opener = re.search(r'^```sh\n(.*?)^```$', (docs / 'agent.mdx').read_text(), re.M | re.S)[1]
assert SAYS in json.loads(run(opener))['about']
ok('agent')

take('Build from source')  # the other container
left = [b for b in blocks if not b['used']] + [c for c, used in inline.items() if not used]
assert not left, left
print(f'{len(blocks)} blocks and {len(inline)} commands in the text, all accounted for')
