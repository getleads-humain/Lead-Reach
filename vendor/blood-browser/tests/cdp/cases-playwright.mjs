// Scripts as a Playwright user writes them: see cases-puppeteer.mjs.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { serve } from './server.mjs';
export const cases = [];
const t = (name, fn, opts = {}) => cases.push({ name, fn, ...opts });
const size = b => [b.readUInt32BE(16), b.readUInt32BE(20)];

// Navigation
t('goto and title', async ({ page, base, eq }) => { const r = await page.goto(base + '/'); eq(r.status(), 200); eq(await page.title(), 'Home'); eq(page.url(), base + '/'); });
t('initial script URL attaches a frame without a blank navigation', async ({ context, page, eq }) => {
  const session = await context.newCDPSession(page);
  await session.send('Page.enable');
  const navigations = [];
  session.on('Page.frameNavigated', ({ frame }) => {
    if (frame.parentId) navigations.push(frame.url);
  });
  await page.setContent('<iframe src="javascript:void(0)"></iframe>', { waitUntil: 'domcontentloaded' });
  const child = page.frames()[1];
  eq(await child.evaluate(() => location.href), 'about:blank');
  await child.waitForLoadState('load', { timeout: 3000 });
  eq(child.url(), '');
  eq(navigations, []);
  await page.evaluate(() => { document.querySelector('iframe').srcdoc = '<p>new</p>'; });
  eq(await child.locator('p').textContent(), 'new');
  eq(navigations, ['about:srcdoc']);
});
t('goto follows redirects', async ({ page, base, eq }) => { const r = await page.goto(base + '/redirect2'); eq(r.url(), base + '/second'); eq(r.request().redirectedFrom().url(), base + '/redirect'); });
t('goto fails when nobody listens', async ({ page, ok }) => { const e = await page.goto('http://127.0.0.1:1/').catch(e => e); ok(/ERR_CONNECTION_REFUSED|ERR_UNSAFE_PORT/.test(e.message), e.message); });
t('goto times out', async ({ page, base, ok }) => { const e = await page.goto(base + '/hang', { timeout: 300 }).catch(e => e); ok(/Timeout 300ms exceeded/.test(e.message), e.message); });
t('goto until commit and networkidle', async ({ page, base, eq }) => { await page.goto(base + '/slow?ms=50', { waitUntil: 'commit' }); await page.goto(base + '/fetcher', { waitUntil: 'networkidle' }); eq(await page.textContent('#out'), 'x,y,z'); });
t('goto a 500 page', async ({ page, base, eq }) => { eq((await page.goto(base + '/error')).status(), 500); });
t('reload, back and forward', async ({ page, base, eq }) => { await page.goto(base + '/'); await page.goto(base + '/second'); await page.goBack(); eq(await page.title(), 'Home'); await page.goForward(); eq(await page.title(), 'Second'); await page.reload(); eq(await page.title(), 'Second'); });
t('clicking a link', async ({ page, base, eq }) => { await page.goto(base + '/'); await page.click('#next'); await page.waitForURL('**/second'); eq(await page.title(), 'Second'); });
t('a fragment link', async ({ page, base, eq }) => { await page.goto(base + '/history'); await page.click('#hash'); eq(page.url(), base + '/history#part'); });
t('waitForURL with pushState', async ({ page, base, eq }) => { await page.goto(base + '/history'); await page.click('#push'); await page.waitForURL('**/pushed'); eq(await page.evaluate(() => history.state), { n: 1 }); });
t('navigate is heard after an isolated world ran', async ({ page, base, eq }) => { await page.goto(base + '/'); await page.evaluate(() => { window.log = []; history.pushState(1, '', '/pushed'); navigation.addEventListener('navigate', e => log.push(e.navigationType)); }); eq(await page.locator('body').count(), 1); await page.goBack(); await page.waitForFunction(() => log.length > 0, null, { timeout: 2000 }).catch(() => {}); eq(await page.evaluate(() => log), ['traverse']); });
t('waitForLoadState', async ({ page, base, eq }) => { await page.goto(base + '/assets', { waitUntil: 'commit' }); await page.waitForLoadState('load'); eq(await page.evaluate(() => document.readyState), 'complete'); });
t('addInitScript', async ({ page, context, base, eq }) => { await context.addInitScript(() => { window.a = 1; }); await page.addInitScript(b => { window.b = b; }, 2); await page.goto(base + '/'); eq(await page.evaluate(() => [window.a, window.b]), [1, 2]); });
t('setContent and content', async ({ page, eq, ok }) => { await page.setContent('<h1>one</h1>'); eq(await page.textContent('h1'), 'one'); ok((await page.content()).includes('<h1>one</h1>')); await page.setContent('<h2>two</h2>'); eq(await page.textContent('h2'), 'two'); });
t('setContent loads subresources', async ({ page, base, eq }) => { await page.goto(base + '/'); await page.setContent(`<link rel=stylesheet href="${base}/style.css"><p id=p>x</p>`); eq(await page.$eval('#p', e => getComputedStyle(e).fontSize), '20px'); });
t('addScriptTag and addStyleTag', async ({ page, base, eq }) => { await page.goto(base + '/'); await page.addScriptTag({ url: '/script.js' }); eq(await page.evaluate(() => fromScript), 7); await page.addStyleTag({ content: 'h1{color:rgb(4,5,6)}' }); eq(await page.$eval('h1', e => getComputedStyle(e).color), 'rgb(4, 5, 6)'); });

// Evaluation
t('evaluate returns structured values', async ({ page, eq, ok }) => { eq(await page.evaluate(() => ({ a: [1, { b: 'c' }], d: null })), { a: [1, { b: 'c' }], d: null }); eq(await page.evaluate(() => undefined), undefined); ok((await page.evaluate(() => new Date(5))).getTime() === 5); });
t('evaluate returns odd values', async ({ page, ok, eq }) => { ok(Number.isNaN(await page.evaluate(() => NaN))); ok(Object.is(await page.evaluate(() => -0), -0)); eq(await page.evaluate(() => 17n), 17n); eq((await page.evaluate(() => /ab/gi)).source, 'ab'); eq(await page.evaluate(() => [...new Set([1, 2])]), [1, 2]); });
t('evaluate returns a cycle', async ({ page, ok }) => { const r = await page.evaluate(() => { const a = { n: 1 }; a.self = a; return a; }); ok(r.self === r); });
t('evaluate takes arguments', async ({ page, eq }) => { eq(await page.evaluate(({ a, b }) => a + b.c, { a: 1, b: { c: 2 } }), 3); eq(await page.evaluate(a => a.map(x => x * 2), [1, 2]), [2, 4]); });
t('evaluate takes handles inside arguments', async ({ page, eq }) => { const h = await page.evaluateHandle(() => ({ v: 9 })); eq(await page.evaluate(({ h, n }) => h.v + n, { h, n: 1 }), 10); });
t('evaluate awaits', async ({ page, eq }) => { eq(await page.evaluate(() => new Promise(r => setTimeout(r, 20, 'late'))), 'late'); });
t('evaluate errors', async ({ page, ok }) => { let e = await page.evaluate(() => { throw new TypeError('odd'); }).catch(e => e); ok(/odd/.test(e.message), e.message); e = await page.evaluate(() => missingName).catch(e => e); ok(/missingName is not defined/.test(e.message), e.message); });
t('evaluate an expression string', async ({ page, eq }) => { eq(await page.evaluate('2 + 3'), 5); eq(await page.evaluate('(() => 4)()'), 4); });
t('$eval, $$eval and $', async ({ page, base, eq }) => { await page.goto(base + '/'); eq(await page.$eval('h1', e => e.textContent), 'Hello'); eq(await page.$$eval('li', l => l.length), 3); eq(await page.$('.none'), null); });
t('JSHandle properties', async ({ page, eq }) => { const h = await page.evaluateHandle(() => ({ a: 1, b: { c: 2 } })); eq(await (await h.getProperty('b')).jsonValue(), { c: 2 }); eq([...(await h.getProperties()).keys()], ['a', 'b']); });

// Locators
t('locator text, count, nth', async ({ page, base, eq }) => { await page.goto(base + '/'); const l = page.locator('li'); eq(await l.count(), 3); eq(await l.nth(1).textContent(), 'b'); eq(await l.first().innerText(), 'a'); eq(await l.last().textContent(), 'c'); eq(await l.allTextContents(), ['a', 'b', 'c']); });
t('getByText', async ({ page, base, eq }) => { await page.goto(base + '/'); eq(await page.getByText('Second paragraph').evaluate(e => e.tagName), 'P'); eq(await page.getByText('second', { exact: false }).count(), 2); });
t('getByRole', async ({ page, base, eq }) => { await page.goto(base + '/roles'); eq(await page.getByRole('button', { name: 'Save' }).textContent(), 'Save'); eq(await page.getByRole('heading', { level: 2 }).textContent(), 'Heading two'); eq(await page.getByRole('button', { name: 'Close dialog' }).textContent(), 'x'); eq(await page.getByRole('checkbox', { checked: true }).count(), 1); eq(await page.getByRole('link').count(), 1); eq(await page.getByRole('listitem').count(), 2); });
t('getByLabel, placeholder, title, alt, test id', async ({ page, base, eq }) => { await page.goto(base + '/roles'); eq(await page.getByLabel('Accept').getAttribute('id'), 'c'); eq(await page.getByPlaceholder('Search here').count(), 1); eq(await page.getByTitle('find it').count(), 1); eq(await page.getByAltText('A cat').count(), 1); eq(await page.getByTestId('note').textContent(), 'Noted'); });
t('locator filter and chaining', async ({ page, base, eq }) => { await page.goto(base + '/roles'); eq(await page.locator('li').filter({ hasText: 'dos' }).count(), 1); eq(await page.locator('nav').locator('a').textContent(), 'Home'); eq(await page.locator('ul', { has: page.locator('li') }).count(), 1); });
t('locator states', async ({ page, base, eq }) => { await page.goto(base + '/roles'); eq(await page.getByText('Off').isDisabled(), true); eq(await page.getByText('Save').isEnabled(), true); eq(await page.locator('#c').isChecked(), true); await page.goto(base + '/boxes'); eq(await page.locator('#box').isVisible(), true); eq(await page.locator('#hidden').isVisible(), false); eq(await page.locator('.none').isVisible(), false); });
t('xpath and nth-match selectors', async ({ page, base, eq }) => { await page.goto(base + '/'); eq(await page.locator('xpath=//li[2]').textContent(), 'b'); eq(await page.locator(':nth-match(li, 3)').textContent(), 'c'); eq(await page.locator('li:has-text("b")').count(), 1); });
t('selectors see into shadow roots', async ({ page, base, eq }) => { await page.goto(base + '/shadow'); eq(await page.locator('#in').textContent(), 'inside'); eq(await page.getByText('shadow text').count(), 1); });
t('strict mode', async ({ page, base, ok }) => { await page.goto(base + '/'); const e = await page.locator('li').textContent().catch(e => e); ok(/strict mode violation/.test(e.message), e.message); });
t('waiting for a locator', async ({ page, base, eq }) => { await page.goto(base + '/late'); await page.locator('#late').waitFor(); eq(await page.locator('#late').textContent(), 'here'); });
t('waitForSelector states', async ({ page }) => { await page.setContent('<p id=a>x</p>'); setTimeout(() => page.evaluate(() => { document.getElementById('a').style.display = 'none'; }).catch(() => {}), 50); await page.waitForSelector('#a', { state: 'hidden' }); setTimeout(() => page.evaluate(() => { document.getElementById('a').remove(); }).catch(() => {}), 50); await page.waitForSelector('#a', { state: 'detached' }); });
t('waitForFunction', async ({ page, eq }) => { await page.evaluate(() => { setTimeout(() => { window.v = 3; }, 50); }); eq(await (await page.waitForFunction(() => window.v)).jsonValue(), 3); });
t('a locator times out with a log', async ({ page, ok }) => { const e = await page.locator('.none').click({ timeout: 200 }).catch(e => e); ok(/Timeout 200ms exceeded/.test(e.message) && /waiting for locator/.test(e.message), e.message); });
t('boundingBox', async ({ page, base, eq }) => { await page.goto(base + '/boxes'); eq(await page.locator('#box').boundingBox(), { x: 30, y: 40, width: 100, height: 50 }); });
t('getAttribute, innerHTML, inputValue', async ({ page, base, eq }) => { await page.goto(base + '/form'); eq(await page.getAttribute('#email', 'placeholder'), 'you@example.com'); await page.fill('#name', 'q'); eq(await page.inputValue('#name'), 'q'); await page.goto(base + '/'); eq(await page.innerHTML('ul'), '<li>a</li><li>b</li><li>c</li>'); });

// Actions
t('click', async ({ page, base, eq }) => { await page.goto(base + '/button'); await page.click('#b'); await page.getByRole('button').click(); eq(await page.textContent('#b'), 'clicked 2'); });
t('double click', async ({ page, base, ok }) => { await page.goto(base + '/mouse'); await page.dblclick('#pad', { position: { x: 10, y: 20 } }); const l = await page.evaluate(() => log); ok(l.includes('dblclick@10,20/0') && l.filter(x => x.startsWith('click')).length === 2, l.join()); });
t('right click and modifiers', async ({ page, base, ok, eq }) => { await page.goto(base + '/mouse'); await page.evaluate(() => pad.addEventListener('click', e => { window.shift = e.shiftKey; })); await page.click('#pad', { modifiers: ['Shift'] }); eq(await page.evaluate(() => window.shift), true); await page.click('#pad', { button: 'right', position: { x: 5, y: 5 } }); ok((await page.evaluate(() => log)).includes('contextmenu@5,5/2')); });
t('popover light dismissal respects primary presses and disabled form controls', async ({ page, eq }) => {
  await page.setContent(`<button id=open popovertarget=pop>open</button><button id=outside>outside</button><button id=disabled disabled>disabled</button><fieldset disabled><button id=fieldset>fieldset</button></fieldset><input id=late type=checkbox onmouseup="this.disabled=true"><div id=pop popover>popover</div><script>window.disabledEvents=[]; for (const id of ['disabled','fieldset']) for (const type of ['pointerdown','mousedown','pointerup','mouseup','click']) document.getElementById(id).addEventListener(type,()=>disabledEvents.push(id+':'+type));</script>`);
  await page.click('#open'); await page.click('#disabled', { force: true });
  eq(await page.evaluate(() => [pop.matches(':popover-open'), disabledEvents]), [false, ['disabled:pointerdown','disabled:pointerup']]);
  await page.click('#open'); await page.click('#fieldset', { force: true });
  eq(await page.evaluate(() => [pop.matches(':popover-open'), disabledEvents]), [false, ['disabled:pointerdown','disabled:pointerup','fieldset:pointerdown','fieldset:pointerup']]);
  await page.click('#late'); eq(await page.evaluate(() => [late.disabled, late.checked]), [true, false]);
  await page.setContent(`<button id=cap disabled>cap</button><script>window.captureEvents=[]; for (const type of ['pointerdown','gotpointercapture','pointerup','lostpointercapture','mousedown','mouseup','click']) cap.addEventListener(type, e => { captureEvents.push(type); if (type === 'pointerdown') cap.setPointerCapture(e.pointerId); });</script>`);
  await page.click('#cap', { force: true }); eq(await page.evaluate(() => captureEvents), ['pointerdown','gotpointercapture','pointerup','lostpointercapture']);
  await page.setContent(`<button id=a>one</button><button id=b>two</button><button id=d disabled>disabled</button><script>window.release=[]; a.onpointerdown=()=>a.disabled=true; for (const x of [a,b,d]) x.onmouseup=()=>release.push(x.id);</script>`);
  await page.mouse.move(10, 10); await page.mouse.down(); await page.mouse.move(70, 10); await page.mouse.up(); eq(await page.evaluate(() => release), ['b']);
  await page.setContent(`<button id=a>one</button><button id=d disabled>disabled</button><script>window.release=[]; a.onpointerdown=e=>e.preventDefault(); a.onmouseup=()=>release.push('canceled'); d.onmouseup=()=>release.push('disabled');</script>`);
  await page.click('#a'); eq(await page.evaluate(() => release), []); await page.click('#d', { force: true }); eq(await page.evaluate(() => release), []);
  await page.setContent(`<button id=open popovertarget=pop>open</button><button id=outside>outside</button><div id=pop popover>popover</div>`);
  await page.click('#open'); await page.click('#outside', { button: 'right' }); eq(await page.evaluate(() => pop.matches(':popover-open')), true);
  await page.click('#outside', { button: 'middle' }); eq(await page.evaluate(() => pop.matches(':popover-open')), true);
  await page.click('#outside'); eq(await page.evaluate(() => pop.matches(':popover-open')), false);
  await page.setContent('<button id=up onpointerup="pop.showPopover()">up</button><div id=pop popover>p</div>'); await page.click('#up'); eq(await page.evaluate(() => pop.matches(':popover-open')), true);
});

t('commandfor light-dismiss invokers require an enabled button and a popover command', async ({ page, eq }) => {
  await page.setContent('<style>button,div{display:block;margin:10px;width:120px;height:30px}#pop{position:absolute;left:300px;top:300px}</style><button id=open popovertarget=pop>open</button><button id=custom commandfor=pop command=--custom>custom</button><div id=unrelated commandfor=pop command=show-popover>unrelated</div><button id=disabled commandfor=pop command=show-popover disabled>disabled</button><button id=command commandfor=pop command=show-popover>command</button><div id=pop popover>p</div>');
  for (const id of ['custom', 'unrelated', 'disabled']) {
    await page.click('#open', { force: true });
    eq(await page.evaluate(() => pop.matches(':popover-open')), true);
    await page.click('#' + id, { force: true });
    eq(await page.evaluate(() => pop.matches(':popover-open')), false);
  }
  await page.click('#open', { force: true });
  eq(await page.evaluate(() => pop.matches(':popover-open')), true);
  await page.click('#command', { force: true });
  eq(await page.evaluate(() => pop.matches(':popover-open')), true);
});
t('click waits until enabled', async ({ page, eq }) => { await page.setContent('<button id=b disabled onclick="window.hit=1">x</button>'); setTimeout(() => page.evaluate(() => { document.getElementById('b').disabled = false; }).catch(() => {}), 80); await page.click('#b'); eq(await page.evaluate(() => window.hit), 1); });
t('click refuses a covered element', async ({ page, ok }) => { await page.setContent('<button id=b style="position:absolute;left:0;top:0">x</button><div style="position:absolute;left:0;top:0;width:200px;height:200px;background:red"></div>'); const e = await page.click('#b', { timeout: 1500 }).catch(e => e); ok(/intercepts pointer events/.test(e.message), e.message); });
t('click scrolls', async ({ page, base, eq }) => { await page.goto(base + '/tall'); await page.click('#low'); eq(await page.getAttribute('#low', 'data-hit'), '1'); });
t('fill', async ({ page, base, eq }) => { await page.goto(base + '/form'); await page.fill('#name', 'Ada'); await page.getByLabel('Email').fill('a@b.c'); await page.fill('#notes', 'l1\nl2'); eq(await page.evaluate(() => [document.getElementById('name').value, email.value, notes.value]), ['Ada', 'a@b.c', 'l1\nl2']); eq(await page.evaluate(() => log.filter(l => l === 'input:name').length), 1); });
t('pressSequentially and press', async ({ page, base, eq }) => { await page.goto(base + '/form'); await page.locator('#name').pressSequentially('abc'); await page.press('#name', 'Backspace'); eq(await page.inputValue('#name'), 'ab'); await page.press('#name', 'Control+a'); await page.press('#name', 'Delete'); eq(await page.inputValue('#name'), ''); });
t('keyboard events', async ({ page, base, eq }) => { await page.goto(base + '/keys'); await page.focus('#k'); await page.keyboard.press('b'); eq(await page.evaluate(() => log), ['keydown:b:KeyB:', 'keypress:b:KeyB:', 'keyup:b:KeyB:']); });
t('keyboard insertText', async ({ page, base, eq }) => { await page.goto(base + '/form'); await page.focus('#name'); await page.keyboard.insertText('嗨'); eq(await page.inputValue('#name'), '嗨'); });
t('check, uncheck and radio', async ({ page, base, eq }) => { await page.goto(base + '/form'); await page.check('#agree'); eq(await page.isChecked('#agree'), true); await page.uncheck('#agree'); eq(await page.isChecked('#agree'), false); await page.getByLabel('Blue').check(); eq(await page.isChecked('#blue'), true); });
t('selectOption', async ({ page, base, eq }) => { await page.goto(base + '/form'); eq(await page.selectOption('#size', 'm'), ['m']); eq(await page.selectOption('#size', { label: 'Large' }), ['l']); eq(await page.selectOption('#many', ['one', 'two']), ['one', 'two']); });
t('hover', async ({ page, eq }) => { await page.setContent('<style>#a:hover{color:rgb(9,9,9)}</style><button id=a>x</button>'); await page.hover('#a'); eq(await page.$eval('#a', e => getComputedStyle(e).color), 'rgb(9, 9, 9)'); });
t('hover tracks the emulated viewport across resizes and frames', async ({ page, eq }) => {
  await page.setViewportSize({ width: 1800, height: 1000 });
  await page.setContent('<!doctype html><div style="position:fixed;inset:0"></div><iframe style="position:absolute;left:1500px;top:800px" srcdoc="<button>test</button>"></iframe>');
  const over = () => page.locator('div').evaluate(e => e.matches(':hover'));
  for (const [x, y] of [[1280, 100], [100, 720], [1799, 999]]) {
    await page.mouse.move(x, y);
    eq(await over(), true);
  }
  const button = page.frameLocator('iframe').locator('button');
  await button.hover();
  eq(await button.evaluate(e => e.matches(':hover')), true);
  await page.setViewportSize({ width: 640, height: 400 });
  await page.mouse.move(639, 399);
  eq(await over(), true);
  await page.mouse.move(640, 399);
  eq(await over(), false);
});
t('drag with the mouse', async ({ page, base, eq }) => { await page.goto(base + '/mouse'); await page.mouse.move(10, 10); await page.mouse.down(); await page.mouse.move(60, 70); await page.mouse.up(); eq(await page.evaluate(() => log.filter(l => /mouse(down|up)/.test(l))), ['mousedown@10,10/0', 'mouseup@60,70/0']); });
t('mouse wheel', async ({ page, base, ok }) => { await page.goto(base + '/tall'); await page.mouse.move(50, 50); await page.mouse.wheel(0, 200); await page.waitForFunction(() => scrollY >= 200); ok(true); });
t('submit a form', async ({ page, base, ok }) => { await page.goto(base + '/form'); await page.fill('#name', 'Z'); await page.selectOption('#size', 'l'); await page.click('#go'); await page.waitForURL('**/submit**'); ok(page.url().includes('name=Z') && page.url().includes('size=l'), page.url()); });
t('focus and blur', async ({ page, base, eq }) => { await page.goto(base + '/form'); await page.focus('#name'); eq(await page.evaluate(() => document.activeElement.id), 'name'); await page.locator('#name').blur(); eq(await page.evaluate(() => document.activeElement.tagName), 'BODY'); });
t('setInputFiles', async ({ page, base, eq }) => { await page.goto(base + '/form'); await page.setInputFiles('#file', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hey') }); eq(await page.$eval('#file', async e => [e.files[0].name, await e.files[0].text()]), ['a.txt', 'hey']); fs.writeFileSync('/tmp/cdp-up2.txt', 'disk'); await page.setInputFiles('#file', '/tmp/cdp-up2.txt'); eq(await page.$eval('#file', e => e.files[0].text()), 'disk'); });
t('dispatchEvent', async ({ page, base, eq }) => { await page.goto(base + '/button'); await page.dispatchEvent('#b', 'click'); eq(await page.textContent('#b'), 'clicked 1'); });

// Pictures
t('screenshot', async ({ page, base, eq }) => { await page.setViewportSize({ width: 400, height: 250 }); await page.goto(base + '/boxes'); eq(size(await page.screenshot()), [400, 250]); });
t('full page and element screenshots', async ({ page, base, eq, ok }) => { await page.goto(base + '/tall'); const [, h] = size(await page.screenshot({ fullPage: true })); ok(h > 3000 && h < 3100, h); await page.goto(base + '/boxes'); eq(size(await page.locator('#box').screenshot()), [100, 50]); });
t('clip and JPEG screenshots', async ({ page, base, eq }) => { await page.goto(base + '/boxes'); eq(size(await page.screenshot({ clip: { x: 0, y: 0, width: 50, height: 20 } })), [50, 20]); eq((await page.screenshot({ type: 'jpeg' })).subarray(0, 2).toString('hex'), 'ffd8'); });
t('screencast updates do not consume child resize events', async ({ context, page, eq }) => {
  await page.setContent('<iframe style="width:200px;height:80px"></iframe>');
  const child = page.frames()[1];
  await child.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const session = await context.newCDPSession(page);
  // Queue the edit and start together: the very first cast can be due
  // before the next rendering opportunity.
  for (const width of [250, 280, 310]) {
    const expression = `window.resized = new Promise(resolve => {
      frames[0].addEventListener('resize', () => resolve(frames[0].innerWidth), { once: true });
      document.querySelector('iframe').style.width = '${width}px';
    }); void 0`;
    await Promise.all([
      session.send('Runtime.evaluate', { expression }),
      session.send('Page.startScreencast', { format: 'png', maxWidth: 240 }),
    ]);
    try { eq(await page.evaluate(() => window.resized), width); }
    finally { await session.send('Page.stopScreencast'); }
  }
});
t('screencast updates layout without a screenshot or geometry read', async ({ context, page }) => {
  const { decode } = await import('../lab/png.mjs');
  await page.setViewportSize({ width: 240, height: 160 });
  await page.setContent('<div style="position:absolute;top:0;left:0;background:blue;width:80px;height:80px"></div>');
  const session = await context.newCDPSession(page);
  const nextPaint = x => new Promise((resolve, reject) => {
    const listener = ({ data, sessionId }) => {
      session.send('Page.screencastFrameAck', { sessionId }).catch(reject);
      const image = decode(Buffer.from(data, 'base64'));
      const i = (40 * image.w + x) * 4;
      if (image.data[i] === 0 && image.data[i + 2] === 255) {
        session.off('Page.screencastFrame', listener);
        resolve();
      }
    };
    session.on('Page.screencastFrame', listener);
  });
  const first = nextPaint(40);
  await session.send('Page.startScreencast', { format: 'png' });
  try {
    await first;
    const second = nextPaint(180);
    await page.evaluate(() => { document.querySelector('div').style.left = '140px'; });
    await second;
  } finally { await session.send('Page.stopScreencast'); }
});
t('screenshot with a mask', async ({ page, base, eq }) => { await page.goto(base + '/boxes'); eq((await page.screenshot({ mask: [page.locator('#box')] })).subarray(1, 4).toString(), 'PNG'); });
t('pdf', async ({ page, base, eq }) => { await page.goto(base + '/'); eq((await page.pdf()).subarray(0, 5).toString(), '%PDF-'); });
t('pdf outline is opt-in per print', async ({ page, context, eq }) => {
  await page.setContent('<h1>Introduction</h1><h2>Details</h2>');
  const session = await context.newCDPSession(page);
  for (const options of [{}, { generateDocumentOutline: true }, { generateDocumentOutline: false }]) {
    const { data } = await session.send('Page.printToPDF', { generateTaggedPDF: true, ...options });
    const pdf = Buffer.from(data, 'base64').toString('latin1');
    eq(/\/Outlines\s+\d+\s+0\s+R/.test(pdf), !!options.generateDocumentOutline);
  }
});
t('pdf text structure is opt-in per print', async ({ page, context, eq }) => {
  await page.setContent('<h1>Introduction</h1><p>A <strong>small</strong> example.</p>');
  const session = await context.newCDPSession(page);
  for (const generateTaggedPDF of [true, false]) {
    const { data } = await session.send('Page.printToPDF', { generateTaggedPDF });
    const pdf = Buffer.from(data, 'base64').toString('latin1');
    eq(/\/StructTreeRoot\s+\d+\s+0\s+R/.test(pdf), generateTaggedPDF);
    eq(/\/StructParents\s+0\b/.test(pdf), generateTaggedPDF);
    eq(/\/ParentTree\s+\d+\s+0\s+R/.test(pdf), generateTaggedPDF);
    eq((pdf.match(/\/S\s*\/P\b/g) || []).length, generateTaggedPDF ? 1 : 0);
    eq((pdf.match(/\/S\s*\/H1\b/g) || []).length, generateTaggedPDF ? 1 : 0);
  }
});
t('pdf text structure follows the selected pages', async ({ page, context, eq }) => {
  await page.setContent('<h1>First</h1><h2 style="break-before:page">Second</h2>');
  const session = await context.newCDPSession(page);
  const { data } = await session.send('Page.printToPDF', { generateTaggedPDF: true, pageRanges: '2' });
  const pdf = Buffer.from(data, 'base64').toString('latin1');
  eq(/\/S\s*\/H1\b/.test(pdf), false);
  eq(/\/S\s*\/H2\b/.test(pdf), true);
  eq(/\/StructParents\s+0\b/.test(pdf), true);
});
t('pdf text structure groups table rows and cells', async ({ page, context, eq }) => {
  await page.setContent('<h1>Invoice</h1><table><tr><th>Item<th>Cost<tr><td>Usage<td><b>30</b>.10</table>');
  const session = await context.newCDPSession(page);
  const { data } = await session.send('Page.printToPDF', { generateTaggedPDF: true });
  const pdf = Buffer.from(data, 'base64').toString('latin1');
  eq((pdf.match(/\/S\s*\/Table\b/g) || []).length, 1);
  eq((pdf.match(/\/S\s*\/TR\b/g) || []).length, 2);
  eq((pdf.match(/\/S\s*\/TH\b/g) || []).length, 2);
  eq((pdf.match(/\/S\s*\/TD\b/g) || []).length, 2);
});
t('pdf text structure keeps the empty first cell under its header', async ({ page, context, eq }) => {
  await page.setContent('<table><tr><th>Item<th>Cost<tr><td></td><td>$30</td></tr></table>');
  const session = await context.newCDPSession(page);
  const { data } = await session.send('Page.printToPDF', { generateTaggedPDF: true });
  const pdf = Buffer.from(data, 'base64').toString('latin1');
  eq((pdf.match(/\/S\s*\/TD\b/g) || []).length, 2);
  eq((pdf.match(/\/Type\s*\/MCR\b/g) || []).length, 3);
});
t('pdf text structure uses resolved row and column spans', async ({ page, context, eq }) => {
  await page.setContent('<table><thead><tr><th colspan="2">Amounts</thead><tbody><tr><td rowspan="0">Cost<td>1<tr><td>2</tbody></table>');
  const session = await context.newCDPSession(page);
  const { data } = await session.send('Page.printToPDF', { generateTaggedPDF: true });
  const pdf = Buffer.from(data, 'base64').toString('latin1');
  eq((pdf.match(/\/ColSpan\s+2\b/g) || []).length, 1);
  eq((pdf.match(/\/RowSpan\s+2\b/g) || []).length, 1);
});
t('pdf text structure keeps an ellipsized heading', async ({ page, context, eq }) => {
  await page.setContent('<h1 style="width:100px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Visible title with a long hidden tail</h1>');
  const session = await context.newCDPSession(page);
  const { data } = await session.send('Page.printToPDF', { generateTaggedPDF: true });
  const pdf = Buffer.from(data, 'base64').toString('latin1');
  eq((pdf.match(/\/S\s*\/H1\b/g) || []).length, 1);
});
t('pdf text structure counts only emitted rows in a row span', async ({ page, context, eq }) => {
  const session = await context.newCDPSession(page);
  for (const span of [2, 3]) {
    await page.setContent(`<table><tr><th rowspan="${span}">Group</th><td>A</td></tr>
      <tr><td style="height:24px"></td></tr><tr><td>B</td><td>C</td></tr></table>`);
    const { data } = await session.send('Page.printToPDF', { generateTaggedPDF: true });
    const pdf = Buffer.from(data, 'base64').toString('latin1');
    eq((pdf.match(/\/S\s*\/TR\b/g) || []).length, 2);
    eq((pdf.match(/\/RowSpan\s+\d+/g) || []), span === 2 ? [] : ['/RowSpan 2']);
  }
});

// Network
t('request and response events', async ({ page, base, ok }) => { const q = [], r = []; page.on('request', x => q.push(x.resourceType())); page.on('response', x => r.push(x.status())); await page.goto(base + '/assets'); for (const k of ['document', 'stylesheet', 'script', 'image']) ok(q.includes(k), q.join()); ok(r.every(s => s === 200), r.join()); });
t('response bodies', async ({ page, base, eq }) => { const r = await page.goto(base + '/api/data'); eq(await r.json(), { items: ['x', 'y', 'z'] }); eq((await r.body()).length, 23); eq(await r.finished(), null); eq(r.headers()['content-type'], 'application/json'); });
t('waitForResponse and waitForRequest', async ({ page, base, eq }) => { await page.goto(base + '/'); const [q, r] = await Promise.all([page.waitForRequest('**/api/echo'), page.waitForResponse('**/api/echo'), page.evaluate(() => fetch('/api/echo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"a":1}' }).then(r => r.text()))]); eq(q.postDataJSON(), { a: 1 }); eq((await r.json()).method, 'POST'); });
t('requestfailed', async ({ page, base, ok }) => { await page.goto(base + '/'); const [q] = await Promise.all([page.waitForEvent('requestfailed'), page.evaluate(() => fetch('/drop').catch(() => {}))]); ok(q.failure().errorText.startsWith('net::ERR_'), q.failure().errorText); });
t('setExtraHTTPHeaders', async ({ page, base, ok }) => { await page.setExtraHTTPHeaders({ foo: 'bar' }); await page.goto(base + '/headers'); ok((await page.textContent('#h')).includes('"foo":"bar"')); });
t('XHR', async ({ page, base, eq }) => { await page.goto(base + '/'); eq(await page.evaluate(() => new Promise(f => { const x = new XMLHttpRequest(); x.open('GET', '/api/data'); x.onload = () => f([x.status, JSON.parse(x.responseText).items.length]); x.send(); })), [200, 3]); });

// Routes
t('route: fulfill', async ({ page, base, eq }) => { await page.route('**/made', r => r.fulfill({ status: 202, contentType: 'text/html', body: '<title>Up</title>made' })); const r = await page.goto(base + '/made'); eq(r.status(), 202); eq(await page.title(), 'Up'); });
t('route: fulfill JSON for a fetch', async ({ page, base, eq }) => { await page.route('**/api/data', r => r.fulfill({ json: { items: ['m'] } })); await page.goto(base + '/fetcher'); await page.waitForFunction(() => out.textContent); eq(await page.textContent('#out'), 'm'); });
t('route: abort', async ({ page, base, eq }) => { await page.route('**/*.png', r => r.abort()); await page.goto(base + '/assets'); eq(await page.$eval('#img', e => e.naturalWidth), 0); });
t('route: continue with changes', async ({ page, base, eq }) => { await page.goto(base + '/'); await page.route('**/api/echo', r => r.continue({ method: 'PUT', postData: 'zz', headers: { ...r.request().headers(), extra: '1' } })); const j = await page.evaluate(() => fetch('/api/echo').then(r => r.json())); eq([j.method, j.body, j.headers.extra], ['PUT', 'zz', '1']); });
t('route: fetch and patch', async ({ page, base, eq }) => { await page.route('**/api/data', async r => { const x = await r.fetch(); const j = await x.json(); j.items.push('w'); await r.fulfill({ response: x, json: j }); }); await page.goto(base + '/fetcher'); await page.waitForFunction(() => out.textContent); eq(await page.textContent('#out'), 'x,y,z,w'); });
t('route on a context, and unroute', async ({ page, context, base, eq }) => { let n = 0; await context.route('**/second', r => { n++; r.continue(); }); await page.goto(base + '/second'); await context.unroute('**/second'); await page.goto(base + '/second'); eq(n, 1); });

// Contexts
t('user agent, locale, viewport options', async ({ browser, base, eq, ok }) => { const c = await browser.newContext({ userAgent: 'Lab/2', locale: 'de-DE', viewport: { width: 333, height: 222 } }); const p = await c.newPage(); await p.goto(base + '/headers'); ok((await p.textContent('#h')).includes('Lab/2')); eq(await p.evaluate(() => [navigator.userAgent, navigator.language, innerWidth, innerHeight]), ['Lab/2', 'de-DE', 333, 222]); eq(await p.evaluate(() => (1234.5).toLocaleString()), '1.234,5'); await c.close(); });
t('timezone option', async ({ browser, eq }) => { const c = await browser.newContext({ timezoneId: 'Asia/Tokyo' }); const p = await c.newPage(); eq(await p.evaluate(() => [new Date(0).getHours(), Intl.DateTimeFormat().resolvedOptions().timeZone]), [9, 'Asia/Tokyo']); await c.close(); });
t('device scale and mobile options', async ({ browser, base, eq }) => { const c = await browser.newContext({ viewport: { width: 100, height: 50 }, deviceScaleFactor: 3 }); const p = await c.newPage(); await p.goto(base + '/boxes'); eq(await p.evaluate(() => devicePixelRatio), 3); eq(size(await p.screenshot()), [300, 150]); await c.close(); });
t('color scheme and reduced motion', async ({ browser, page, eq }) => { const c = await browser.newContext({ colorScheme: 'dark', reducedMotion: 'reduce' }); const p = await c.newPage(); eq(await p.evaluate(() => [matchMedia('(prefers-color-scheme: dark)').matches, matchMedia('(prefers-reduced-motion: reduce)').matches]), [true, true]); await c.close(); await page.emulateMedia({ media: 'print' }); eq(await page.evaluate(() => matchMedia('print').matches), true); });
t('javaScriptEnabled: false', async ({ browser, base, eq }) => { const c = await browser.newContext({ javaScriptEnabled: false }); const p = await c.newPage(); await p.goto(base + '/late'); await new Promise(r => setTimeout(r, 250)); eq(await p.locator('#late').count(), 0); await c.close(); });
t('httpCredentials', async ({ browser, base, eq }) => { const c = await browser.newContext({ httpCredentials: { username: 'user', password: 'pass' } }); const p = await c.newPage(); eq((await p.goto(base + '/auth')).status(), 200); await c.close(); });
t('offline', async ({ page, context, base, ok }) => { await context.setOffline(true); const e = await page.goto(base + '/').catch(e => e); ok(/ERR_INTERNET_DISCONNECTED/.test(e.message), e.message); await context.setOffline(false); ok((await page.goto(base + '/')).ok()); });
t('cookies', async ({ page, context, base, eq, ok }) => { await context.addCookies([{ name: 'k', value: 'v', url: base }]); await page.goto(base + '/headers'); ok((await page.textContent('#h')).includes('k=v')); await page.goto(base + '/set-cookie'); eq((await context.cookies()).map(c => c.name).sort(), ['a', 'k', 'secret']); eq((await context.cookies(base)).find(c => c.name === 'secret').httpOnly, true); await context.clearCookies(); eq(await context.cookies(), []); });
t('a changed cookie is heard after an isolated world ran', async ({ page, context, base, eq }) => { await page.goto(base + '/'); await page.evaluate(() => { window.log = []; cookieStore.addEventListener('change', e => log.push(...e.changed.map(c => '+' + c.name), ...e.deleted.map(c => '-' + c.name))); }); eq(await page.locator('body').count(), 1); await context.addCookies([{ name: 'k', value: 'v', url: base }]); await page.waitForFunction(() => log.length > 0, null, { timeout: 2000 }).catch(() => {}); eq(await page.locator('body').count(), 1); await context.addCookies([{ name: 'k', value: 'v', url: base, expires: 1 }]); await page.waitForFunction(() => log.length > 1, null, { timeout: 2000 }).catch(() => {}); eq(await page.evaluate(() => log), ['+k', '-k']); });
t('storageState', async ({ browser, page, context, base, eq }) => { await page.goto(base + '/set-cookie'); await page.evaluate(() => localStorage.setItem('x', 'y')); const s = await context.storageState(); eq(s.cookies.length, 2); eq(s.origins[0].localStorage, [{ name: 'x', value: 'y' }]); const c = await browser.newContext({ storageState: s }); const p = await c.newPage(); await p.goto(base + '/'); eq(await p.evaluate(() => localStorage.getItem('x')), 'y'); await c.close(); });
t('files and cookies are read while routed requests redirect and preflight', async ({ page, context, base, eq }) => { await context.addCookies([{ name: 'k', value: 'v', url: base }]); await page.goto(base + '/'); await page.route('**/never', r => r.abort()); const other = base.includes('127.0.0.1') ? base.replace('127.0.0.1', 'localhost') : base.replace('localhost', '127.0.0.1'); await page.evaluate(other => { document.body.innerHTML = '<input type=file>'; window.sizes = []; window.empty = 0; document.querySelector('input').onchange = e => { if (e.target.files.length) sizes.push(e.target.files[0].size); }; const go = () => fetch('/redirect2').catch(() => {}).then(() => fetch(other + '/api/echo', { headers: { 'x-a': '1' } })).catch(() => {}).then(go); for (let i = 0; i < 6; i++) go(); setInterval(() => { if (!document.cookie.includes('k=v')) empty++; }, 1); }, other); const file = fileURLToPath(import.meta.url), size = fs.statSync(file).size; for (let i = 0; i < 60; i++) { await page.setInputFiles('input', file); await page.setInputFiles('input', []); } eq(await page.evaluate(() => ({ wrong: sizes.filter(n => n === 0).length, count: sizes.length, last: sizes.at(-1), empty })), { wrong: 0, count: 60, last: size, empty: 0 }); });
t('cookies from fetch and XMLHttpRequest reach the context', async ({ context, page, base, eq, ok }) => {
  const other = await context.newPage(); await page.goto(base + '/');
  eq(await page.evaluate(() => fetch('/set-cookie-redirect', { redirect: 'error' }).then(() => 'ok', () => 'failed')), 'failed');
  eq((await context.cookies()).map(c => c.name), ['moved'], 'a refused redirect');
  for (const how of ['fetch', 'xhr']) for (const [path, names] of [['/set-cookie', ['a', 'secret']], ['/set-cookie-redirect', ['moved']]]) {
    await context.clearCookies();
    await page.evaluate(([how, path]) => how === 'fetch' ? fetch(path).then(r => r.text()) : new Promise(done => { const x = new XMLHttpRequest(); x.onload = done; x.open('GET', path); x.send(); }), [how, path]);
    eq((await context.storageState()).cookies.map(c => c.name).sort(), names, how + ' ' + path);
    await other.goto(base + '/headers'); ok((await other.textContent('#h')).includes(names[0] + '=1'), how + ' ' + path);
  }
});
t('several contexts and pages', async ({ browser, context, page, base, eq }) => { const c = await browser.newContext(); const p = await c.newPage(); await Promise.all([page.goto(base + '/'), p.goto(base + '/second')]); eq([await page.title(), await p.title()], ['Home', 'Second']); const q = await context.newPage(); eq(context.pages().length, 2); await q.close(); eq(context.pages().length, 1); await c.close(); });
t('localStorage is shared in a context', async ({ page, context, base, eq }) => { await page.goto(base + '/'); await page.evaluate(() => localStorage.setItem('s', '1')); const p = await context.newPage(); await p.goto(base + '/second'); eq(await p.evaluate(() => localStorage.getItem('s')), '1'); });
t('localStorage changes notify other same-context tabs without echo or cross-context leakage', async ({ browser, page, context, base, eq }) => {
  await page.goto(base + '/');
  const peer = await context.newPage();
  await peer.goto(base + '/second');
  const isolated = await browser.newContext();
  const outsider = await isolated.newPage();
  try {
    await outsider.goto(base + '/');
    for (const p of [page, peer, outsider]) {
      await p.evaluate(() => { window.storageLog = []; addEventListener('storage', e => storageLog.push([e.key, e.oldValue, e.newValue, e.url, e.storageArea === localStorage])); });
    }
    const sourceURL = peer.url();
    await peer.evaluate(() => localStorage.setItem('issue-290', 'one'));
    await page.waitForFunction(() => storageLog.length === 1);
    eq(await page.evaluate(() => [storageLog, localStorage.getItem('issue-290')]), [[['issue-290', null, 'one', sourceURL, true]], 'one']);
    await peer.evaluate(() => { localStorage.removeItem('issue-290'); localStorage.setItem('clear-me', 'yes'); localStorage.clear(); localStorage.setItem('same', 'v'); localStorage.setItem('same', 'v'); });
    await page.waitForFunction(() => storageLog.length === 5);
    eq(await page.evaluate(() => storageLog), [
      ['issue-290', null, 'one', sourceURL, true],
      ['issue-290', 'one', null, sourceURL, true],
      ['clear-me', null, 'yes', sourceURL, true],
      [null, null, null, sourceURL, true],
      ['same', null, 'v', sourceURL, true],
    ]);
    await new Promise(resolve => setTimeout(resolve, 50));
    eq(await page.evaluate(() => storageLog.length), 5);
    eq(await peer.evaluate(() => storageLog), []);
    eq(await outsider.evaluate(() => [localStorage.getItem('issue-290'), storageLog]), [null, []]);
  } finally { await isolated.close(); }
});
t('localStorage changes reach same-origin frames and popups only once', async ({ page, context, base, eq }) => {
  // Stay on one site while changing the port, so the child and the source
  // use the same storage partition even with third-party partitioning.
  const second = await serve();
  try {
    const other = second.base;
    await page.goto(base + '/');
    await page.setContent(`<iframe src="${other}/frame-a"></iframe>`);
    const child = page.frame({ url: other + '/frame-a' });
    const source = await context.newPage();
    await source.goto(other + '/second');
    const opener = await context.newPage();
    await opener.goto(other + '/');
    const [popup] = await Promise.all([opener.waitForEvent('popup'), opener.evaluate(() => { window.open('/second'); })]);
    await popup.waitForLoadState();
    for (const p of [page, child, source, opener, popup]) {
      await p.evaluate(() => {
        window.storageLog = [];
        addEventListener('storage', e => storageLog.push([e.key, e.newValue, e.url, e.storageArea === localStorage]));
      });
    }
    await source.evaluate(() => { localStorage.setItem('shared', 'hello'); sessionStorage.setItem('private', 'hidden'); });
    for (const p of [child, opener, popup]) {
      await p.waitForFunction(() => storageLog.length > 0);
      eq(await p.evaluate(() => [storageLog, localStorage.shared, sessionStorage.getItem('private')]),
         [[['shared', 'hello', source.url(), true]], 'hello', null]);
    }
    eq(await page.evaluate(() => [storageLog, localStorage.getItem('shared')]), [[], null]);
    eq(await source.evaluate(() => storageLog), []);
  } finally { second.close(); }
});
t('a request through the context', async ({ context, page, base, eq }) => { await page.goto(base + '/set-cookie'); const r = await context.request.get(base + '/api/echo'); eq((await r.json()).headers.cookie.includes('a=1'), true); });

// Events
t('console', async ({ page, eq }) => { const got = []; page.on('console', m => got.push([m.type(), m.text()])); await page.evaluate(() => { console.log('a', 1, { b: 2 }); console.error('x'); console.info('i'); }); while (got.length < 3) await new Promise(r => setTimeout(r, 5)); eq(got, [['log', 'a 1 {b: 2}'], ['error', 'x'], ['info', 'i']]); });
t('pageerror', async ({ page, base, eq }) => { const [e] = await Promise.all([page.waitForEvent('pageerror'), page.goto(base + '/throws')]); eq([e.name, e.message], ['Error', 'page broke']); });
t('dialogs', async ({ page, base, eq }) => { await page.goto(base + '/dialogs'); page.once('dialog', d => d.accept()); await page.click('#c'); eq(await page.evaluate(() => window.r), true); page.once('dialog', d => { eq(d.defaultValue(), 'anon'); d.accept('Jo'); }); await page.click('#p'); eq(await page.evaluate(() => window.r), 'Jo'); });
t('a dialog waits for its answer while a request redirects or preflights', async ({ page, base, eq }) => { await page.goto(base + '/'); page.on('dialog', async d => { await new Promise(r => setTimeout(r, 200)); await d.accept().catch(() => {}); }); const other = base.includes('127.0.0.1') ? base.replace('127.0.0.1', 'localhost') : base.replace('localhost', '127.0.0.1'); eq(await page.evaluate(other => { fetch(other + '/api/echo', { headers: { 'x-a': '1' } }).catch(() => {}); fetch('/redirect2').catch(() => {}); return confirm('sure?'); }, other), true); });
t('window.open waits for init scripts while a request redirects or preflights', async ({ page, context, base, eq }) => { await context.addInitScript(() => { window.ready = 1; }); await page.goto(base + '/'); const other = base.includes('127.0.0.1') ? base.replace('127.0.0.1', 'localhost') : base.replace('localhost', '127.0.0.1'); const got = []; for (let i = 0; i < 10; i++) got.push(await page.evaluate(other => { fetch(other + '/api/echo', { headers: { 'x-a': '1' } }).catch(() => {}); fetch('/redirect2').catch(() => {}); const w = window.open(''), ready = w.ready; w.close(); return ready; }, other)); eq(got, Array(10).fill(1)); });
t('dialogs are dismissed without a listener', async ({ page, base, eq }) => { await page.goto(base + '/dialogs'); await page.click('#c'); eq(await page.evaluate(() => window.r), false); });
t('exposeFunction and exposeBinding', async ({ page, context, base, eq }) => { await page.exposeFunction('add', (a, b) => a + b); await context.exposeBinding('where', s => s.page.url()); await page.goto(base + '/'); eq(await page.evaluate(() => add(2, 3)), 5); eq(await page.evaluate(() => where()), base + '/'); });
t('popup', async ({ page, base, eq }) => { await page.goto(base + '/popup'); const [p] = await Promise.all([page.waitForEvent('popup'), page.click('#open')]); await p.waitForLoadState(); eq(await p.title(), 'Second'); });
t('a target=_blank link', async ({ page, context, base, eq }) => { await page.goto(base + '/popup'); const [p] = await Promise.all([context.waitForEvent('page'), page.click('#blank')]); await p.waitForLoadState(); eq(new URL(p.url()).pathname, '/second'); });
t('close events', async ({ page, eq }) => { let n = 0; page.on('close', () => n++); await page.close(); eq(n, 1); eq(page.isClosed(), true); });

// Frames
t('frames by name and url', async ({ page, base, eq }) => { await page.goto(base + '/frames'); eq(page.frames().length, 4); eq(await page.frame('one').textContent('#p'), 'inside a'); eq(await page.frame({ url: /frame-b/ }).textContent('#p'), 'inside b'); });
t('frameLocator', async ({ page, base, eq }) => { await page.goto(base + '/frames'); const f = page.frameLocator('#one'); await f.locator('button').click(); eq(await f.locator('body').getAttribute('data-hit'), '1'); await f.locator('#i').fill('in'); eq(await f.locator('#i').inputValue(), 'in'); eq(await page.frameLocator('#two').frameLocator('iframe').locator('h1').textContent(), 'Second page'); });
t('contentFrame and ownerFrame', async ({ page, base, eq, ok }) => { await page.goto(base + '/frames'); const h = await page.$('#one'); const f = await h.contentFrame(); eq(f.name(), 'one'); ok((await h.ownerFrame()) === page.mainFrame()); eq(await (await f.frameElement()).getAttribute('id'), 'one'); });
t('frame navigation', async ({ page, base, eq }) => { await page.goto(base + '/frames'); const f = page.frame('one'); await f.goto(base + '/second'); eq(await f.title(), 'Second'); });

// Other
t('ariaSnapshot', async ({ page, ok }) => { await page.setContent('<h1>Title</h1><button>Go</button>'); const s = await page.locator('body').ariaSnapshot(); ok(s.includes('- heading "Title" [level=1]') && s.includes('- button "Go"'), s); });
t('a CDP session', async ({ page, context, eq }) => { const s = await context.newCDPSession(page); eq((await s.send('Runtime.evaluate', { expression: '1+1' })).result.value, 2); await s.detach(); });
t('evaluate many times', async ({ page, eq }) => { let n = 0; for (let i = 0; i < 100; i++) n += await page.evaluate(x => x, i); eq(n, 4950); });
t('viewport size', async ({ page, eq }) => { eq(await page.evaluate(() => [innerWidth, innerHeight, screen.width]), [1280, 720, 1280]); await page.setViewportSize({ width: 600, height: 400 }); eq(await page.evaluate(() => innerWidth), 600); });
t('a page keeps a clock', async ({ page, ok }) => { const a = await page.evaluate(() => performance.now()); await page.waitForTimeout(30); ok(await page.evaluate(() => performance.now()) - a >= 25); });

// Wider ground
t('download by attachment', async ({ page, base, eq }) => { await page.goto(base + '/downloads'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('#att')]); eq(d.suggestedFilename(), 'data.bin'); eq([...fs.readFileSync(await d.path())], [0, 1, 2, 250, 251]); eq(page.url(), base + '/downloads'); });
t('download by attribute and saveAs', async ({ page, base, eq }) => { await page.goto(base + '/downloads'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('#attr')]); eq(d.suggestedFilename(), 'named.txt'); await d.saveAs('/tmp/cdp-saved.txt'); eq(fs.readFileSync('/tmp/cdp-saved.txt', 'utf8'), 'plain body'); });
t('download a blob', async ({ page, base, eq }) => { await page.goto(base + '/downloads'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('#blob')]); eq(d.suggestedFilename(), 'made.txt'); eq(fs.readFileSync(await d.path(), 'utf8'), 'made here'); });
t('a POST form', async ({ page, base, eq }) => { await page.goto(base + '/post'); await page.click('#go'); await page.waitForURL('**/api/echo'); eq(JSON.parse(await page.textContent('body')).body, 'field=a+b%26c&t=x'); });
t('fill and type in contenteditable', async ({ page, base, eq }) => { await page.goto(base + '/edit'); await page.fill('#e', 'filled'); eq(await page.textContent('#e'), 'filled'); await page.locator('#e').press('End'); await page.locator('#e').pressSequentially('!'); eq(await page.textContent('#e'), 'filled!'); });
t('triple-click a flex item inside an editable link', async ({ page, eq }) => {
  await page.setContent('<!doctype html><div contenteditable id="editor"><span id="left">Start </span><a id="link" href="#" style="display:inline-flex"><span id="label">Red door</span></a><span id="right"> end</span></div>');
  await page.evaluate(() => {
    document.onclick = e => e.preventDefault();
    document.onbeforeinput = e => {
      e.preventDefault();
      const [r] = e.getTargetRanges();
      window.result = [document.activeElement.id, r.startContainer.parentNode.id, r.startOffset, r.endContainer.nodeName, r.endContainer.id || r.endContainer.parentNode.id, r.endOffset];
    };
  });
  await page.locator('#label').click({ clickCount: 3 });
  await page.keyboard.press('x');
  eq(await page.evaluate(() => window.result), ['editor', 'label', 0, 'SPAN', 'right', 0]);
  // Bare text is still part of the surrounding paragraph.
  await page.locator('#link').evaluate(el => { el.textContent = 'Red door'; window.result = null; });
  await page.locator('#link').click({ clickCount: 3 });
  await page.keyboard.press('y');
  eq(await page.evaluate(() => window.result), ['editor', 'left', 0, '#text', 'right', 4]);
});
t('file chooser', async ({ page, base, eq }) => { fs.writeFileSync('/tmp/cdp-choose2.txt', 'chosen'); await page.goto(base + '/form'); const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('#file')]); await c.setFiles('/tmp/cdp-choose2.txt'); eq(await page.$eval('#file', e => e.files[0].name), 'cdp-choose2.txt'); });
t('dragTo', async ({ page, base, eq }) => { await page.goto(base + '/drag'); await page.locator('#src').dragTo(page.locator('#dst')); eq(await page.textContent('#dst'), 'cargo'); });
t('a cross-origin frame', async ({ page, base, eq }) => { await page.goto(base + '/cross'); const f = page.frameLocator('#far'); await f.locator('button').click(); eq(await f.locator('body').getAttribute('data-hit'), '1'); });
t('WebSocket events', async ({ page, base, eq }) => { const [w] = await Promise.all([page.waitForEvent('websocket'), page.goto(base + '/socket')]); const m = await w.waitForEvent('framereceived'); eq(m.payload, 'echo ping'); });
t('worker response CSP controls imports and their redirects', async ({ page, eq }) => {
  const hits = [];
  const outside = createServer((req, res) => {
    hits.push('outside');
    res.writeHead(200, { 'Content-Type': 'text/javascript' }).end('self.value = 9');
  });
  const site = createServer((req, res) => {
    if (req.url === '/service.js') return res.writeHead(200, {
      'Content-Type': 'text/javascript', 'Content-Security-Policy': "script-src 'self'"
    }).end("importScripts('/service-import.js'); if (self.value !== 7) throw Error('missing service import')");
    if (req.url === '/data-policy') return res.writeHead(200, {
      'Content-Type': 'text/html', 'Content-Security-Policy': "worker-src data:; script-src 'self'"
    }).end('<title>inherited policy</title>');
    if (req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>worker policy</title>');
    if (req.url === '/redirect') {
      hits.push(req.url);
      return res.writeHead(302, { Location: 'http://127.0.0.1:' + outside.address().port + '/other.js' }).end();
    }
    res.setHeader('Content-Type', 'text/javascript');
    if (req.url.startsWith('/worker/')) {
      const name = req.url.slice('/worker/'.length);
      res.setHeader('Content-Security-Policy', name === 'denied'
        ? "script-src 'none'; script-src-elem http:"
        : "script-src 'self'; script-src-elem 'none'");
      if (name === 'redirect') return res.end(`
        let failure = '';
        addEventListener('securitypolicyviolation', e => postMessage([failure, e.effectiveDirective, e.blockedURI]));
        try { importScripts('/redirect'); postMessage('unexpected success'); } catch (e) { failure = e.name; }
      `);
      return res.end('try { importScripts("/' + name + '"); postMessage(self.value); } catch (e) { postMessage(e.name); }');
    }
    hits.push(req.url);
    res.end('self.value = 7');
  });
  const listen = server => new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  try {
    await listen(outside);
    await listen(site);
    await page.goto('http://127.0.0.1:' + site.address().port + '/');
    const run = name => page.evaluate(name => new Promise(resolve => {
      const worker = new Worker('/worker/' + name);
      worker.onmessage = e => { worker.terminate(); resolve(e.data); };
      worker.onerror = () => { worker.terminate(); resolve('worker failed'); };
    }), name);
    eq(await run('allowed'), 7);
    eq(await run('denied'), 'NetworkError');
    eq(await run('redirect'), ['NetworkError', 'script-src', 'http://127.0.0.1:' + outside.address().port]);
    await page.goto('http://127.0.0.1:' + site.address().port + '/data-policy');
    const value = await page.evaluate(() => new Promise(resolve => {
      const source = 'try { importScripts(' + JSON.stringify(location.origin + '/inherited') +
        '); postMessage([self.origin, self.value]); } catch (e) { postMessage(e.name); }';
      const worker = new Worker('data:text/javascript,' + encodeURIComponent(source));
      worker.onmessage = e => { worker.terminate(); resolve(e.data); };
      worker.onerror = () => { worker.terminate(); resolve('worker failed'); };
    }));
    eq(value, ['null', 7]);
    await page.goto('http://127.0.0.1:' + site.address().port + '/');
    eq(await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.register('/service.js');
      await navigator.serviceWorker.ready;
      return registration.unregister();
    }), true);
    eq(hits.filter(path => path !== '/favicon.ico'), ['/allowed', '/redirect', '/inherited', '/service-import.js']);
  } finally {
    for (const server of [site, outside]) { server.close(); server.closeAllConnections(); }
  }
});
for (const setup of ['new', 'deleted store', 'controller restore', 'resizable buffer']) {
  t('IndexedDB: a page and a worker alternate writes / ' + setup, async ({ page, context, base, eq }) => {
    // Restore into a new target before either of its two connections writes.
    if (setup === 'controller restore') {
      const seed = page;
      await seed.goto(base + '/');
      await seed.evaluate(() => new Promise((resolve, reject) => {
        const r = indexedDB.open('shared', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('rows');
        r.onsuccess = () => { r.result.close(); resolve(); };
        r.onerror = () => reject(r.error);
      }));
      page = await context.newPage();
    }
    await page.goto(base + '/');
    const result = await page.evaluate(async setup => {
      // The worker and page must both hold connections. Start each step
      // only after the previous commit (not just the request's success).
      const source = `
        const open = deleted => new Promise((resolve, reject) => {
          const r = indexedDB.open('shared', 1);
          r.onupgradeneeded = () => {
            if (deleted) r.result.createObjectStore('discard');
            r.result.createObjectStore('rows');
            if (deleted) r.result.deleteObjectStore('discard');
          };
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
        const step = (db, key, value = key) => new Promise((resolve, reject) => {
          const tx = db.transaction('rows', key ? 'readwrite' : 'readonly');
          const s = tx.objectStore('rows');
          if (key) s.put(value, key);
          const keys = s.getAllKeys();
          tx.oncomplete = () => resolve(keys.result);
          tx.onabort = () => reject(tx.error);
        });`;
      const { open, step } = new Function(source + 'return { open, step }')();
      const db = await open(setup === 'deleted store');
      const url = URL.createObjectURL(new Blob([source + `
        let db;
        onmessage = async e => {
          db ??= await open();
          postMessage(await step(db, e.data));
        };`], { type: 'text/javascript' }));
      const worker = new Worker(url);
      const ask = key => new Promise((resolve, reject) => {
        worker.onmessage = e => resolve(e.data);
        worker.onerror = e => reject(Error(e.message));
        worker.postMessage(key);
      });
      try {
        if (setup === 'controller restore') await ask('');
        let value = 'a';
        if (setup === 'resizable buffer') {
          const buf = new ArrayBuffer(4, { maxByteLength: 16 });
          value = { buf, tracking: new Uint8Array(buf, 1), fixed: new Uint8Array(buf, 1, 3), view: new DataView(buf, 1) };
          value.tracking[0] = 42;
        }
        await step(db, 'a', value);
        const first = await ask('b'), seen = await step(db);
        let lengths = [];
        if (setup === 'resizable buffer') {
          const { buf, tracking, fixed, view } = await new Promise((resolve, reject) => {
            const tx = db.transaction('rows');
            const r = tx.objectStore('rows').get('a');
            tx.oncomplete = () => resolve(r.result);
            tx.onabort = () => reject(tx.error);
          });
          if (buf.resizable) buf.resize(9);
          lengths = [buf.maxByteLength, tracking.length, fixed.length, view.byteLength, tracking[0]];
        }
        await step(db, 'c');
        const second = await ask('d');
        db.close();
        const reopened = await open();
        try { return { keys: [first, seen, second, await step(reopened)], lengths }; }
        finally { reopened.close(); }
      } finally { db.close(); worker.terminate(); URL.revokeObjectURL(url); }
    }, setup);
    if (setup === 'resizable buffer') eq(result.lengths, [16, 8, 3, 8, 42]);
    eq(result.keys, [['a', 'b'], ['a', 'b'], ['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd']]);
  });
}

t('a page with a worker', async ({ page, base }) => { await page.goto(base + '/worker'); await page.getByText('worker says 40').waitFor(); });
t('a single-page app', async ({ page, base, eq }) => { await page.goto(base + '/spa'); await page.getByRole('link', { name: 'A' }).click(); await page.waitForURL('**/spa/a'); eq(await page.textContent('#view'), 'at /spa/a'); });
t('a device', async ({ browser, base, eq }) => { const c = await browser.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: 'Phone/2' }); const p = await c.newPage(); await p.goto(base + '/button'); await p.tap('#b'); eq(await p.textContent('#b'), 'clicked 1'); eq(await p.evaluate(() => navigator.maxTouchPoints > 0), true); await c.close(); });
t('getByRole in a table', async ({ page, base, eq }) => { await page.goto(base + '/table'); eq(await page.getByRole('row').count(), 51); eq(await page.getByRole('row', { name: 'n7 7' }).getByRole('cell').nth(1).textContent(), '7'); });
t('request timing and sizes', async ({ page, base, ok }) => { const [r] = await Promise.all([page.waitForEvent('requestfinished'), page.goto(base + '/')]); const z = await r.sizes(); ok(z.responseBodySize > 100, JSON.stringify(z)); ok(r.timing().startTime > 0); });
t('serverAddr', async ({ page, base, eq }) => { const r = await page.goto(base + '/'); eq((await r.serverAddr()).ipAddress, '127.0.0.1'); });
t('waitForEvent with a predicate', async ({ page, eq }) => { const w = page.waitForEvent('console', m => m.text() === 'two'); await page.evaluate(() => { console.log('one'); console.log('two'); }); eq((await w).text(), 'two'); });
t('locator.evaluateAll and boundingBox after scroll', async ({ page, base, eq, ok }) => { await page.goto(base + '/table'); eq(await page.locator('td').evaluateAll(l => l.length), 100); await page.locator('tr').last().scrollIntoViewIfNeeded(); const b = await page.locator('tr').last().boundingBox(); ok(b.y >= 0 && b.y < 720, b.y); });
t('pause on a dialog does not block other pages', async ({ page, context, base, eq }) => { await page.goto(base + '/dialogs'); const p = await context.newPage(); let d; page.on('dialog', x => { d = x; }); const click = page.click('#a'); while (!d) await new Promise(r => setTimeout(r, 5)); await p.goto(base + '/'); eq(await p.title(), 'Home'); await d.accept(); await click; });
t('geolocation', async ({ browser, base, eq }) => { const c = await browser.newContext({ geolocation: { latitude: 10, longitude: 20 }, permissions: ['geolocation'] }); const p = await c.newPage(); await p.goto(base + '/'); eq(await p.evaluate(() => new Promise((y, n) => navigator.geolocation.getCurrentPosition(x => y([x.coords.latitude, x.coords.longitude]), e => y(e.message)))), [10, 20]); await c.close(); });
t('beforeunload dialog', async ({ page, base, eq }) => { await page.goto(base + '/button'); await page.evaluate(() => { window.addEventListener('beforeunload', e => { e.preventDefault(); e.returnValue = 'x'; }); }); await page.click('#b'); const [d] = await Promise.all([page.waitForEvent('dialog'), page.close({ runBeforeUnload: true })]); eq(d.type(), 'beforeunload'); await d.accept(); });
t('coverage', async ({ page, base, ok, eq }) => { await page.coverage.startJSCoverage(); await page.coverage.startCSSCoverage(); await page.goto(base + '/cover'); const [j, c] = [await page.coverage.stopJSCoverage(), await page.coverage.stopCSSCoverage()]; const f = j.find(x => x.url.endsWith('/cover.js')).functions; eq(f.map(x => [x.functionName, x.ranges[0].count]), [['', 1], ['ran', 1], ['idle', 0]]); ok(c[0].ranges.length >= 1); });
t('debugger retains named empty eval scripts across sessions', async ({ context, page, eq }) => {
  const session = await context.newCDPSession(page);
  await session.send('Debugger.enable');
  await page.coverage.startJSCoverage();
  await page.coverage.stopJSCoverage();
  const scripts = [];
  session.on('Debugger.scriptParsed', event => scripts.push(event));
  const source = '// comment only\n//# sourceURL=empty-eval.js';
  eq(await page.evaluate(text => (0, eval)(text), source), undefined);
  // Drain preceding events, including any queued during evaluation.
  await session.send('Runtime.evaluate', { expression: '0' });
  const named = scripts.filter(s => s.url.includes('empty-eval.js'));
  eq(named.map(s => [s.url, s.hasSourceURL]), [['empty-eval.js', true]]);
  const { scriptSource } = await session.send('Debugger.getScriptSource', { scriptId: named[0].scriptId });
  eq(scriptSource, source);
});
t('browser.startTracing', async ({ browser, page, base, ok }) => { await browser.startTracing(page, { screenshots: true }); await page.goto(base + '/assets'); const t = JSON.parse((await browser.stopTracing()).toString()); ok(t.traceEvents.some(e => e.name === 'ResourceSendRequest')); });
t('trace category toplevel reports timed tasks', async ({ browser, page, ok }) => {
  await browser.startTracing(page, { categories: ['-*', 'toplevel'] });
  await page.evaluate(() => document.title = 'work');
  const { traceEvents } = JSON.parse((await browser.stopTracing()).toString());
  ok(traceEvents.some(e => e.cat === 'toplevel' && e.ph === 'X' && Number.isFinite(e.ts) && e.dur >= 0));
});
t('trace category filter in traceConfig', async ({ context, page, base, ok }) => {
  const session = await context.newCDPSession(page);
  const events = [];
  session.on('Tracing.dataCollected', ({ value }) => events.push(...value));
  await session.send('Tracing.start', {
    traceConfig: { includedCategories: ['devtools.*'], excludedCategories: ['*'] },
  });
  await page.goto(base + '/assets');
  const complete = new Promise(resolve => session.once('Tracing.tracingComplete', resolve));
  await session.send('Tracing.end');
  await complete;
  const seen = new Set(events.map(e => e.cat));
  ok(seen.has('devtools.timeline'), [...seen].join());
  ok(!seen.has('blink.user_timing'));
  ok(!seen.has('disabled-by-default-devtools.screenshot'));
});
t('trace category selection', async ({ browser, page, base, ok }) => {
  for (const category of ['blink.user_timing', 'devtools.timeline']) {
    await browser.startTracing(page, { categories: ['-*', category] });
    await page.goto(base + '/assets');
    const { traceEvents } = JSON.parse((await browser.stopTracing()).toString());
    const seen = new Set(traceEvents.map(e => e.cat));
    ok(seen.has(category), [...seen].join());
    ok(!seen.has(category === 'blink.user_timing' ? 'devtools.timeline' : 'blink.user_timing'));
    ok(!seen.has('disabled-by-default-devtools.screenshot'));
  }
});
t('context tracing with snapshots', async ({ context, page, base, ok }) => { await context.tracing.start({ screenshots: true, snapshots: true }); await page.goto(base + '/button'); await page.click('#b'); await context.tracing.stop({ path: '/tmp/cdp-trace.zip' }); ok(fs.statSync('/tmp/cdp-trace.zip').size > 1000); });
t('clock control', async ({ page, base, eq }) => { await page.clock.install({ time: new Date('2024-02-02T08:00:00Z') }); await page.goto(base + '/'); eq(await page.evaluate(() => new Date().getFullYear()), 2024); await page.evaluate(() => { window.n = 0; setInterval(() => window.n++, 1000); }); await page.clock.runFor(3500); eq(await page.evaluate(() => window.n), 3); });
t('clipboard', async ({ browser, base, eq }) => { const c = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] }); const p = await c.newPage(); await p.goto(base + '/'); await p.evaluate(() => navigator.clipboard.writeText('copied')); eq(await p.evaluate(() => navigator.clipboard.readText()), 'copied'); await c.close(); });
t('HAR recording', async ({ browser, base, ok }) => { const c = await browser.newContext({ recordHar: { path: '/tmp/cdp.har' } }); const p = await c.newPage(); await p.goto(base + '/assets'); await c.close(); const h = JSON.parse(fs.readFileSync('/tmp/cdp.har', 'utf8')); ok(h.log.entries.some(e => e.request.url.endsWith('/style.css') && e.response.status === 200), h.log.entries.length); });

// Worlds, windows and workers.
t('isolated worlds: the page cannot disturb a library', async ({ page, base, eq }) => { await page.goto(base + '/'); await page.evaluate(() => { Array.prototype.map = () => { throw new Error('page'); }; Element.prototype.matches = () => false; JSON.stringify = () => 'page'; window.Promise = null; document.body.innerHTML = '<button>One</button><button>Two</button>'; }); eq(await page.locator('button').count(), 2); await page.getByRole('button', { name: 'Two' }).click(); eq(await page.locator('button:has-text("One")').count(), 1); });
t('popup: opener, writing into it, closing it', async ({ page, base, eq }) => { await page.goto(base + '/'); const [p] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => { window.w = open('', 'side', 'width=320,height=240'); w.document.body.innerHTML = '<h1>Hi</h1>'; w.fromOpener = 5; })]); eq(await p.locator('h1').textContent(), 'Hi'); eq(await p.evaluate(() => [window.fromOpener, name, opener !== null, innerWidth]), [5, 'side', true, 320]); eq(await p.opener() === page, true); const gone = p.waitForEvent('close'); await page.evaluate(() => w.close()); await gone; eq(await page.evaluate(() => w.closed), true); });
t('popup: messages both ways, and it survives its opener navigating', async ({ page, base, eq }) => { await page.goto(base + '/'); const [p] = await Promise.all([page.waitForEvent('popup'), page.evaluate(u => { window.got = new Promise(r => onmessage = e => r(e.data)); window.w = open(u); }, base + '/form')]); await p.waitForLoadState(); await p.evaluate(() => opener.postMessage({ n: 7 }, '*')); eq(await page.evaluate(() => got), { n: 7 }); await page.goto(base + '/second'); eq(await p.evaluate(() => 1 + 1), 2); eq(await p.locator('#name').count(), 1); });
t('worker: evaluate, console, and its end', async ({ page, base, eq }) => { await page.goto(base + '/'); const said = page.waitForEvent('console', m => m.text() === 'from worker'); const [w] = await Promise.all([page.waitForEvent('worker'), page.evaluate(() => { window.k = new Worker(URL.createObjectURL(new Blob(['self.n = 40; console.log("from worker")']))); })]); eq((await said).text(), 'from worker'); eq(await w.evaluate(() => self.n + 2), 42); eq(page.workers().length, 1); const gone = w.waitForEvent('close'); await page.evaluate(() => k.terminate()); await gone; eq(page.workers().length, 0); });
t('frames: a hundred navigations of one frame', async ({ page, base, eq }) => { await page.goto(base + '/'); eq(await page.evaluate(async () => { const f = document.createElement('iframe'); document.body.append(f); for (let i = 0; i < 100; i++) await new Promise(r => { f.onload = r; f.srcdoc = `<script>var n = ${i}<\/script>`; }); return f.contentWindow.n; }), 99); eq(page.frames().length, 2); });

// A page and its frames: natives of one given nodes of the other.
const FAR = {
  'getComputedStyle': () => getComputedStyle(p).display + w.getComputedStyle(document.body).display,
  'XMLSerializer': () => new XMLSerializer().serializeToString(p).includes('inside a'),
  'TreeWalker and XPath': () => document.createTreeWalker(p, 4).nextNode().data + document.evaluate('.//p', d, null, 9, null).singleNodeValue.id,
  'MutationObserver': async () => { const l = []; const m = new MutationObserver((r, o) => l.push([r.length, r[0].type, o === m, r[0].target === p])); m.observe(p, { attributes: true }); p.setAttribute('x', '1'); await new Promise(r => setTimeout(r, 30)); m.disconnect(); p.setAttribute('x', '2'); await new Promise(r => setTimeout(r, 30)); return l; },
  'ResizeObserver and IntersectionObserver': async () => { const one = K => new Promise(r => { const o = new K(e => { o.disconnect(); r([e.length, e[0].target === p]); }); o.observe(p); }); return [await one(ResizeObserver), await one(IntersectionObserver)]; },
  'dispatchEvent': () => { let got; p.addEventListener('zz', e => { got = [e.type, e.target === p, e.detail.a]; e.preventDefault(); }, { once: true }); const e = new CustomEvent('zz', { detail: { a: 5 }, cancelable: true }); return [p.dispatchEvent(e), e.defaultPrevented, got]; },
  'prototype methods and arrays': () => [Element.prototype.getAttribute.call(p, 'id'), document.contains(p), Array.isArray(w.eval('[1]')), JSON.stringify(w.eval('({a:[1,{b:2}]})'))],
};
for (const [name, fn] of Object.entries(FAR)) t(`a frame's nodes: ${name}`, async ({ page, base, eq }) => {
  await page.goto(base + '/frames');
  const got = await page.evaluate(src => { window.w = frames.one; window.d = w.document; window.p = d.getElementById('p'); return (0, eval)(`(${src})`)(); }, fn.toString());
  eq(got, { 'getComputedStyle': 'blockblock', 'XMLSerializer': true, 'TreeWalker and XPath': 'inside ap', 'MutationObserver': [[1, 'attributes', true, true]], 'ResizeObserver and IntersectionObserver': [[1, true], [1, true]], 'dispatchEvent': [false, true, ['zz', true, 5]], 'prototype methods and arrays': ['p', false, true, '{"a":[1,{"b":2}]}'] }[name]);
});
t('a frame: a library works in it from outside', async ({ page, base, eq }) => { await page.goto(base + '/frames'); eq(await page.evaluate(() => { const f = frames.one; f.document.body.insertAdjacentHTML('beforeend', '<b id=n>new</b>'); const r = f.document.createRange(); r.selectNodeContents(f.document.getElementById('n')); const s = f.getSelection(); s.removeAllRanges(); s.addRange(r); return s.toString(); }), 'new'); });

t('scrollIntoViewIfNeeded inside a scroll container', async ({ page, eq }) => { await page.setContent(`<style>li{height:20px;margin:0;padding:0}div{height:60px;overflow-x:hidden;overflow-y:scroll;padding:0;margin:0}</style><div><ul>${Array.from({ length: 10 }, (_, i) => `<li>Item ${i + 1}</li>`).join('')}</ul></div>`); const h = await page.$('text=Item 8'); await h.scrollIntoViewIfNeeded(); eq(await page.evaluate(() => document.querySelector('div').scrollTop), 136); await h.scrollIntoViewIfNeeded(); eq(await page.evaluate(() => document.querySelector('div').scrollTop), 136); });
t('scrollIntoViewIfNeeded scrolls the page around a frame', async ({ page, base, ok }) => { await page.goto(base + '/tall'); await page.evaluate(() => { const f = document.createElement('iframe'); f.srcdoc = '<div style="height:900px"></div><button>deep</button>'; document.body.append(f); return new Promise(r => { f.onload = r; }); }); await page.frames()[1].locator('button').click({ timeout: 4000 }); ok(await page.evaluate(() => scrollY) > 1000); });
t('going back within a document whose address stays', async ({ page, base, eq }) => { await page.goto(base + '/'); await page.evaluate(() => { history.pushState({ n: 1 }, '', location.href); addEventListener('popstate', () => { document.body.dataset.answer = confirm('ready?'); }); }); page.on('dialog', d => d.accept()); eq(await page.goBack({ timeout: 4000 }), null); eq(await page.evaluate(() => document.body.dataset.answer), 'true'); });
t('a page that posts to itself forever still answers', async ({ page, base, eq }) => { await page.goto(base + '/'); await page.evaluate(() => { const c = new MessageChannel(); c.port1.onmessage = () => { window.n = (window.n || 0) + 1; c.port2.postMessage(0); }; c.port2.postMessage(0); }); await page.waitForFunction(() => window.n > 100, null, { polling: 10, timeout: 3000 }); await page.click('#next', { timeout: 3000 }); await page.waitForURL('**/second'); eq(await page.title(), 'Second'); });
t('sheets of a document that is written again', async ({ page, eq }) => { await page.setContent('<style>b{color:red}</style><b>x</b>'); await page.evaluate(() => { window.old = document.styleSheets[0]; old.cssRules[0].style.color = 'blue'; }); await page.setContent('<style>@media all{b{color:lime}}</style><b>x</b>'); eq(await page.evaluate(() => [document.styleSheets.length, document.styleSheets[0] === old, document.styleSheets[0].cssRules[0].cssRules.length, getComputedStyle(document.querySelector('b')).color]), [1, false, 1, 'rgb(0, 255, 0)']); });
t('a sheet of a nameless type is used, one of another type is not', async ({ page, base, eq }) => { await page.route('**/*.css', r => r.fulfill({ body: 'b{color:rgb(1,2,3)}', headers: { 'content-type': r.request().url().includes('plain') ? 'text/plain' : 'x-unknown' } })); await page.goto(base + '/'); const see = async n => { await page.setContent(`<!DOCTYPE html><link rel=stylesheet href=/${n}.css><b>x</b>`); return page.evaluate(() => getComputedStyle(document.querySelector('b')).color); }; eq([await see('odd'), await see('plain')], ['rgb(1, 2, 3)', 'rgb(0, 0, 0)']); });
t('files: headers, and sheets that scripts cannot read', async ({ page, eq, ok }) => { const dir = fs.mkdtempSync('/tmp/cdp-file-'); fs.writeFileSync(dir + '/a.html', '<link rel=stylesheet href=a.css><p>f</p>'); fs.writeFileSync(dir + '/a.css', 'p{color:red}'); const r = await page.goto(`file://${dir}/a.html`); eq(Object.keys(await r.allHeaders()).sort(), ['content-type', 'last-modified']); ok(Math.abs(Date.parse((await r.allHeaders())['last-modified']) - Date.now()) < 60000); eq(await page.evaluate(() => { try { return document.styleSheets[0].cssRules.length; } catch (e) { return e.name; } }), 'SecurityError'); fs.rmSync(dir, { recursive: true }); });
t('chrome://crash', async ({ page, eq }) => { const gone = page.waitForEvent('crash', { timeout: 5000 }); page.goto('chrome://crash').catch(() => {}); await gone; const e = await page.evaluate(() => 1).catch(e => e); eq(/crashed/.test(e.message), true); });
t('service worker: clients of navigations, fetches and other origins', async ({ page, base, eq }) => {
  await page.goto(base + '/sw-app/');
  eq(await page.evaluate(async () => {
    await navigator.serviceWorker.register('sw.js'); if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.oncontrollerchange = r; });
    const f = document.createElement('iframe'); f.src = 'snap/one'; document.body.append(f); await new Promise(r => { f.onload = r; });
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'http://elsewhere.test/x.css'; document.head.append(l); await new Promise(r => { l.onload = l.onerror = r; });
    return [JSON.parse(f.contentDocument.body.textContent), await (await fetch('snap/two')).json(), getComputedStyle(document.querySelector('p')).color];
  }), [{ mode: 'navigate', client: false, resulting: true, found: null }, { mode: 'cors', client: true, resulting: false, found: '/sw-app/' }, 'rgb(1, 2, 3)']);
});

t('Content Security Policy: scripts, eval, styles, requests, sockets, and the events', async ({ page, base, eq }) => {
  await page.addInitScript(() => { window.told = []; document.addEventListener('securitypolicyviolation', e => told.push(`${e.effectiveDirective} ${e.blockedURI.replace(/^\w+:.*/, 'url')}`)); });
  await page.goto(base + '/csp'); await page.waitForFunction(() => window.f === 0 && window.w === 1, null, { timeout: 4000 }); await page.waitForTimeout(50);
  eq(await page.evaluate(() => [window.a ?? null, window.b, window.e, getComputedStyle(document.querySelector('p')).color, eval('2+2')]), [null, 1, 'EvalError', 'rgb(0, 0, 0)', 4]);
  eq([...new Set(await page.evaluate(() => told))].sort(), ['connect-src url', 'script-src eval', 'script-src-elem inline', 'style-src-attr inline']);
});
t('bypassCSP', async ({ browser, base, eq }) => { const c = await browser.newContext({ bypassCSP: true }); const p = await c.newPage(); await p.goto(base + '/csp'); eq(await p.evaluate(() => [window.a, getComputedStyle(document.querySelector('p')).color]), [1, 'rgb(255, 0, 0)']); await c.close(); });
t('click preserves a focus handler text selection', async ({ page, eq }) => {
  await page.setContent('<input id=i value=12 onfocus="this.select()">');
  await page.click('#i');
  eq(await page.evaluate(() => [i.selectionStart, i.selectionEnd]), [0, 2]);
  await page.keyboard.type('7');
  eq(await page.inputValue('#i'), '7');
});
t('focus selection is a drag anchor and explicit identical ranges count', async ({ page, eq }) => {
  await page.setContent('<input id=i value=abcdef onfocus="this.setSelectionRange(0, 2)">');
  const box = await page.locator('#i').boundingBox();
  await page.mouse.move(box.x + 5, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 5, box.y + box.height / 2);
  await page.mouse.up();
  eq(await page.evaluate(() => [i.selectionStart, i.selectionEnd]), [0, 6]);
  await page.setContent('<input id=i value=abcdef onfocus="this.setSelectionRange(2, 5)">');
  const left = await page.locator('#i').boundingBox();
  await page.mouse.move(left.x + left.width * 0.58, left.y + left.height / 2);
  await page.mouse.down();
  await page.mouse.move(left.x + left.width * 0.08, left.y + left.height / 2);
  await page.mouse.up();
  eq(await page.evaluate(() => [i.selectionStart, i.selectionEnd]), [1, 5]);
  await page.setContent('<button id=b>blur</button><input id=i value=12 onfocus="this.select()">');
  await page.click('#i'); await page.click('#b'); await page.click('#i');
  eq(await page.evaluate(() => [i.selectionStart, i.selectionEnd]), [0, 2]);
});
t('focus select preserves email and number input actions', async ({ page, eq }) => {
  await page.setContent('<input id=e type=email value=a@b.c onfocus="this.select()"><input id=n type=number value=12 onfocus="this.select()">');
  await page.click('#e'); await page.keyboard.type('z');
  eq(await page.inputValue('#e'), 'z');
  await page.click('#n'); await page.keyboard.type('7');
  eq(await page.inputValue('#n'), '7');
});
