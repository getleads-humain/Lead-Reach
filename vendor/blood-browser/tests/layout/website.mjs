// Real resources and used sizes, including the intrinsic SVG ratio. The
// static probe intentionally doesn't fetch <img>, so use the page probe.
import http from 'node:http';
import { Browser, load } from '../lab/cdp.mjs';
import { run } from '../lab/util.mjs';

const cases = new Map();
const sentence = 'It runs JavaScript, takes screenshots and turns pages into Markdown. One native program, with its own engine.';
const grid = '<div style="display:grid;width:300px">';
cases.set('implicit-column', grid + '<p style="min-width:0">' + sentence + '</p></div>');
cases.set('auto-flex-span', `<div style='display:grid;grid-template:"s t" "s m" 1fr/100px 1fr'>
  <div style="grid-area:s;height:300px">s</div><main style="grid-area:m">m</main></div>`);
for (const display of ['grid', 'flex']) {
  for (const ws of ['pre', 'pre-wrap', 'pre-line', 'break-spaces']) {
    cases.set('space-'+display+'-'+ws, `<pre><code style="display:${display};white-space:${ws};flex-direction:column;gap:8px;line-height:24px"><span>one</span>
<span>two</span></code></pre>`);
  }
}
for (const track of ['auto','1fr','minmax(0,1fr)']) {
  cases.set('image-'+track, `<div style="display:grid;width:300px;grid-template-columns:${track}"><img src="/wide.svg" width="1526" height="462" style="width:100%;height:auto"></div>`);
}
const image = '<img src="/wide.svg" style="height:22px;width:auto;max-width:100%">';
cases.set('float-image', '<div style="float:left">'+image+'</div>');
cases.set('flex-image', '<div style="display:flex"><div>'+image+'</div></div>');
cases.set('direct-image', '<div style="display:flex">'+image+'</div>');
cases.set('flex-cross', '<div style="height:30px;display:flex"><svg style="height:100%" viewBox="0 0 16 16"></svg></div>');
cases.set('balance', '<p style="width:400px;font:16px/24px Arial;text-wrap:balance"><span>'+sentence+'</span></p>');
cases.set('balance-inline', '<h2 style="width:350px;font-size:32px;text-wrap:balance"><span>Everything else <em>is in the docs.</em></span></h2>');

for (const max of ['100%', '50%']) {
  for (const minimum of ['auto','0']) {
    cases.set('flex-shrink-'+max+'-'+minimum,
      `<div style="width:175px;display:flex;align-items:center;gap:12px">
        <img src="/wide.svg" style="height:22px;width:auto;max-width:${max};min-width:${minimum}">
        <span style="flex:none;width:110px">Label</span></div>`);
  }
}
cases.set('trailing-break', '<pre><span>one\n</span><span>two\n\n</span><span>three</span></pre>');
cases.set('empty-inline', '<pre><span>\n\n</span><span>hello</span></pre>');

for (const token of ['a-longword-b','longword a b','a b longword']) {
  for (const padding of ['0 10px 0 6px','0 10px 0 0']) {
    cases.set('min-'+token+'-'+padding,
      `<div style="width:min-content;font:16px/20px Liberation Mono"><code style="font:inherit;padding:${padding}">${token}</code></div>`);
  }
}

const port = 'width:200px;height:200px;box-sizing:border-box;overflow:auto;padding:16px;position:relative';
for (const display of ['block','flex','grid']) {
  cases.set('scroll-'+display, `<div id="port" style="${port};display:${display}"><div style="height:932px"></div></div>`);
}
for (const [kind,child] of Object.entries({
  margin:'<div style="width:440px;height:932px;margin:3px 4px 5px 6px"></div>',
  relative:'<div style="width:440px;height:932px;position:relative;left:25px;top:27px"></div>',
  absolute:'<div style="width:440px;height:932px;position:absolute;left:23px;top:27px"></div>',
  descendant:'<div style="width:0;height:0"><div style="width:440px;height:932px"></div></div>',
  lines:'x<br>'.repeat(10),
})) {
  cases.set('scroll-'+kind, `<div id="port" style="${port};font:16px/30px Arial;border:2px solid">${child}</div>`);
}

cases.set('hanging-code', `<pre style="font:13px/18px Liberation Mono,ui-monospace,monospace">
<div style="width:150px;padding-left:2ch;text-indent:-2ch;white-space:pre-wrap">first
<span>second</span></div></pre>`);

for (const outer of ['float:left','display:inline-block','display:inline-flex']) {
  for (const height of ['height:50%','max-height:100%']) {
    cases.set('limited-image-'+outer+'-'+height,
      `<div style="${outer};box-sizing:border-box;height:38px;padding:7px"><img style="display:block;${height}" src="/wide.svg"></div>`);
  }
}
cases.set('image-dimension-suffix','<div style="display:inline-block"><img src="/wide.svg" width="47px" height="31px"></div>');
cases.set('video-ratio','<div style="display:flex"><video width="72" height="48" style="height:auto"></video></div>');

cases.set('generated-image', `<style>aside {display:inline-block}aside::before{content:url("/tile.svg");margin-right:5px}</style>
  <aside>Weather</aside><span>Report</span>`);
cases.set('visible-disclosure', `<style>details::details-content{content-visibility:visible}</style>
  <details><summary>Weather</summary><div style="height:51px">Forecast</div></details><div>Below</div>`);
cases.set('ordinary-disclosure', `<details><summary>Weather</summary><div style="height:51px">Forecast</div></details><div>Below</div>`);

const server = http.createServer((req,res) => {
  if (req.url === '/tile.svg') {
    res.setHeader('content-type','image/svg+xml');
    res.end('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="27"><rect width="32" height="27"/></svg>');
    return;
  }
  if (req.url === '/wide.svg') {
    res.setHeader('content-type','image/svg+xml');
    res.end('<svg xmlns="http://www.w3.org/2000/svg" width="822" height="144" viewBox="0 0 822 144"><rect width="822" height="144"/></svg>');
    return;
  }
  const body = cases.get(decodeURIComponent(req.url.slice(1)));
  if (!body) { res.writeHead(404); res.end(); return; }
  res.setHeader('content-type','text/html');
  res.end('<!doctype html><meta charset="utf-8"><style>*{margin:0}</style>'+body);
});
const viewport = {width:400,height:600};
const expr = `JSON.stringify(Array.from(document.body.querySelectorAll("*"),function(e){
  var r=e.getBoundingClientRect(), a=[e.localName,r.x,r.y,r.width,r.height];
  if (e.id === "port") a.push(e.scrollWidth,e.scrollHeight);
  return a
}))`;
const browser = await Browser.launch();
let passed = 0;
try {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  for (const name of cases.keys()) {
    const url = 'http://127.0.0.1:'+server.address().port+'/'+encodeURIComponent(name);
    const page = await browser.page(viewport);
    try {
      await load(page,url,{...viewport,quiet:5});
      const want = JSON.parse(await page.eval(expr));
      const result = await run(process.env.SITE_PROBE || '/tmp/site-probe',
        [url,String(viewport.width),String(viewport.height),'viewport',expr],{timeout:20000});
      if (result.code !== 0) throw Error(name+': '+(result.stderr || result.signal || result.code));
      const data = JSON.parse(result.stdout)[2];
      const got = typeof data === 'string' ? JSON.parse(data) : data;
      const match = want.length && got.length === want.length && want.every(([tag,...rect],i) =>
        got[i][0] === tag && rect.every((v,k) => Math.abs(v-got[i][k+1]) <= (k < 4 ? 1 : 0)));
      if (match) passed++;
      else console.error(name, 'Chrome', JSON.stringify(want), 'Blood', JSON.stringify(got));
    } finally { await page.close(); }
  }
} finally { server.close(); await browser.close(); }
console.log(passed+'/'+cases.size+' website reductions within 1 CSS px');
if (passed !== cases.size) process.exitCode = 1;
