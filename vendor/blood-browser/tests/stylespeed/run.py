"""Run offline. Arguments: capture directory, executable (or chrome), sample count (0 for fingerprints), optional number of Blood processes."""
from pathlib import Path
from statistics import median
import subprocess
import sys
import threading

root, exe, count = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3])
processes = int(sys.argv[4]) if len(sys.argv) > 4 else 1
fonts = sorted(Path('/usr/share/fonts/truetype/liberation').glob('*.ttf'))
paths = sorted(root.glob('*.html'))


def report(rows):
    print(*(round(median(col), 3) for col in zip(*rows)), flush=True)


def blood(path):
    setup, warm_times, fresh = [], [], []
    for _ in range(processes):
        out = subprocess.check_output([exe, path, str(count), *fonts], text=True, timeout=90)
        if not count:
            assert out.splitlines()[-1].startswith('check ')
            print(path.stem, out.splitlines()[-1], flush=True)
            return
        header, warm, *times = out.splitlines()
        setup.append([int(x)/1e6 for x in header.split()[1:4]])
        fresh.append([int(x)/1e6 for x in warm.split()[1:3]])
        warm_times.extend([int(x)/1e6 for x in line.split()[1:3]] for line in times)
    print(path.stem, *warm.split()[3:], end=' ')
    print(*(round(median(col), 3) for col in zip(*setup)), end=' ')
    print(*(round(median(col), 3) for col in zip(*fresh)), end=' ')
    report(warm_times)


def trace(browser, html):
    page = browser.new_page(viewport={'width': 1280, 'height': 720}, java_script_enabled=False)
    page.route('**/*', lambda route: route.abort())
    cdp = page.context.new_cdp_session(page)
    events = []
    done = threading.Event()
    cdp.on('Tracing.dataCollected', lambda e: events.extend(e['value']))
    cdp.on('Tracing.tracingComplete', lambda _: done.set())
    cdp.send('Tracing.start', {'categories': 'devtools.timeline', 'transferMode': 'ReportEvents'})
    page.set_content(html, wait_until='domcontentloaded')
    cdp.send('Page.getLayoutMetrics')
    cdp.send('Tracing.end')
    for _ in range(500):
        if done.is_set():
            break
        page.wait_for_timeout(10)
    assert done.is_set()
    page.context.close()
    totals = [sum(e['dur'] for e in events if e['name'] == name and 'dur' in e)/1000
              for name in ('UpdateLayoutTree', 'Layout')]
    assert min(totals) > 0, totals
    return totals


if exe == 'chrome':
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', headless=True, args=['--disable-lcd-text', '--font-render-hinting=slight'])
        print(browser.version, 'UpdateLayoutTree Layout')
        for path in paths:
            html = path.read_text()
            trace(browser, html)
            print(path.stem, end=' ')
            report([trace(browser, html) for _ in range(count)])
        browser.close()
else:
    assert fonts
    if count:
        print('page styles boxes parse ua sheets coldStyle coldLayout style layout')
    for path in paths:
        blood(path)
