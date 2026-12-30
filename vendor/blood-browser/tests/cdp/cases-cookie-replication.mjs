// node tests/cdp/run.mjs --browser PATH --lib cookie-replication --jobs 1
import { createServer } from 'node:http';
export const cases = [];
const t = (name, fn) => cases.push({ name, fn });

t('cookies retain peer script and HTTP writes while another tab is blocked', async ({ page, context, eq }) => {
  let entered, release;
  const waiting = new Promise(resolve => { entered = resolve; });
  const responses = [];
  const site = createServer((req, res) => {
    const url = new URL(req.url, 'http://site.test');
    if (url.pathname === '/gate') { release = () => { if (!res.writableEnded) res.end('go'); }; entered(); return; }
    if (url.pathname === '/set') {
      responses.push([res, url.searchParams.get('name')]);
      if (responses.length === 2) for (const [reply, name] of responses) {
        reply.setHeader('set-cookie', `${name}=1; Path=/; HttpOnly`);
        reply.end('stored');
      }
      return;
    }
    res.setHeader('content-type', 'text/html');
    res.end('<title>cookies</title>');
  });
  await new Promise(resolve => site.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${site.address().port}`;
  const names = async () => (await context.cookies()).map(c => c.name).sort();
  try {
    const peer = await context.newPage();
    await page.goto(origin); await peer.goto(origin);
    const slow = page.evaluate(() => {
      const request = new XMLHttpRequest();
      request.open('GET', '/gate', false); request.send();
      document.cookie = 'slow=1; Path=/';
    });
    await waiting;
    await peer.evaluate(() => { document.cookie = 'quick=1; Path=/'; });
    release(); await slow;
    eq(await names(), ['quick', 'slow']);
    const fresh = await context.newPage();
    await fresh.goto(origin);
    for (const p of [page, peer, fresh]) await p.waitForFunction(() => document.cookie.includes('quick=1') && document.cookie.includes('slow=1'));
    await Promise.all([page.evaluate(() => fetch('/set?name=first')), peer.evaluate(() => fetch('/set?name=second'))]);
    eq(await names(), ['first', 'quick', 'second', 'slow']);
    await peer.evaluate(() => { document.cookie = 'quick=; Max-Age=0; Path=/'; });
    eq(await names(), ['first', 'second', 'slow']);
    for (const p of [page, fresh]) await p.waitForFunction(() => !document.cookie.includes('quick='));
    await context.clearCookies();
    eq(await names(), []);
    for (const p of [page, peer, fresh]) await p.waitForFunction(() => document.cookie === '');
  } finally {
    release?.();
    site.closeAllConnections();
    await new Promise(resolve => site.close(resolve));
  }
});

t('cookie recreation preserves capacity eviction in the sender, context and a new tab', async ({ page, context, base, eq }) => {
  await page.goto(base);
  await page.evaluate(() => {
    for (let i = 0; i < 180; i++) document.cookie = `k${i}=old; Path=/`;
  });
  eq((await context.cookies()).length, 180);
  await page.evaluate(() => {
    document.cookie = 'k0=; Path=/; Max-Age=0';
    document.cookie = 'k0=new; Path=/';
    document.cookie = 'extra=1; Path=/';
  });
  const expected = ['k0', 'extra', ...Array.from({ length: 178 }, (_, i) => `k${i + 2}`)].sort();
  eq((await context.cookies()).map(c => c.name).sort(), expected);
  const fresh = await context.newPage();
  await fresh.goto(base);
  const names = () => document.cookie.split(/; */).filter(Boolean).map(c => c.split('=')[0]).sort();
  for (const p of [page, fresh]) eq(await p.evaluate(names), expected);
});

t('script and HTTP cookie removal batches preserve an unrelated peer cookie', async ({ page, context, eq }) => {
  const site = createServer((req, res) => {
    if (req.url === '/remove') res.setHeader('set-cookie', Array.from({ length: 179 }, (_, i) => `k${i}=; Max-Age=0; Path=/`));
    res.setHeader('content-type', 'text/html');
    res.end('<title>cookie removals</title>');
  });
  await new Promise(resolve => site.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${site.address().port}`;
  try {
    await page.goto(origin);
    await page.evaluate(() => {
      for (let i = 0; i < 179; i++) document.cookie = `k${i}=old; Path=/`;
      document.cookie = 'keep=peer; Path=/';
    });
    eq((await context.cookies()).length, 180);
    await page.evaluate(() => {
      for (let i = 0; i < 1025; i++) document.cookie = `k${i}=; Max-Age=0; Path=/`;
    });
    eq((await context.cookies()).map(c => c.name), ['keep']);
    const fresh = await context.newPage();
    await fresh.goto(origin);
    for (const p of [page, fresh]) eq(await p.evaluate(() => document.cookie), 'keep=peer');
    await page.evaluate(() => {
      for (let i = 0; i < 179; i++) document.cookie = `k${i}=again; Path=/`;
    });
    eq((await context.cookies()).length, 180);
    await page.evaluate(() => fetch('/remove'));
    eq((await context.cookies()).map(c => c.name), ['keep']);
    for (const p of [page, fresh]) await p.waitForFunction(() => document.cookie === 'keep=peer');
  } finally {
    site.closeAllConnections();
    await new Promise(resolve => site.close(resolve));
  }
});

t('a popup publishes full cookie batches after the opener closes', async ({ page, context, base, eq }) => {
  await page.goto(base);
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.evaluate(() => void window.open('/second', 'popup')),
  ]);
  await popup.waitForLoadState();
  await page.close();
  await popup.evaluate(() => {
    for (let i = 0; i < 129; i++) document.cookie = `k${i}=1; Path=/`;
  });
  eq((await context.cookies()).length, 129);
  const fresh = await context.newPage();
  await fresh.goto(base);
  eq(await fresh.evaluate(() => document.cookie.split('; ').length), 129);
});
