// Post-build integration check, not a dependency of the site or browser build.
// Compare content, not pixels. Use the same probe in the two engines.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {REPO,run,freePort} from '../lab/util.mjs';
import {control} from '../../tools/docs/results.mjs';

const {values:{bin,web,chrome}} = parseArgs({options:{
  bin:{type:'string',default:'blood-browser'},web:{type:'string',default:'apps/web'},
  chrome:{type:'string',default:process.env.CHROME ?? '/usr/bin/google-chrome'}
}});
const {chromium} = createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
const {serve} = await import(pathToFileURL(path.resolve(web,'scripts/serve.mjs')));
const docs = path.join(REPO,'apps/web/content/docs');
const slugs = JSON.parse(fs.readFileSync(path.join(docs,'meta.json'))).pages.filter(s=>!s.startsWith('---'));

function probe() {
  const selector = location.pathname === '/' ? 'h1,h2,#support h3,#support li' : 'article h1,article h2,article h3,article tr,article pre';
  return Array.from(document.querySelectorAll(selector), el => {
    const box = el.getBoundingClientRect();
    // textContent joins adjacent cells without a separator.
    const content = el.tagName === 'TR' ? Array.from(el.cells, cell => cell.textContent) : el.textContent;
    return [el.tagName,content,box.width > 0 && box.height > 0];
  });
}
// The landing page reads these lists at build time. Catch dropped rows,
// malformed Markdown, reordered claims and a stale build in both browsers.
const sections=fs.readFileSync(path.join(REPO,'docs/SUPPORT.md'),'utf8').split(/^## /m);
const support=['Works','Not yet'].flatMap(title=>{
  const matches=sections.filter(section=>section.startsWith(title+'\n'));
  assert.equal(matches.length,1,'expected one support section: '+title);
  const items=matches[0].split('\n').filter(line=>line.startsWith('- ')).map(line=>{
    const row=line.match(/^- \*\*(.+?)\.\*\* (.+)$/);
    assert(row,'malformed support item: '+line);
    return ['LI',row[1]+' '+row[2],true];
  });
  assert(items.length,'empty support section: '+title);
  return [['H3',title,true],...items];
});
const start = performance.now();
const host = await serve();
let browser, passed=0;
try {
  const port=await freePort();
  browser = await chromium.launch({executablePath:chrome,args:['--remote-debugging-port='+port,
    '--disable-lcd-text','--font-render-hinting=slight']});
  // Run the same migration job on Chrome, without changing its assertions.
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'docs-migrate-'));
  try {
    const source=fs.readFileSync(path.join(docs,'migrate.mdx'),'utf8');
    const [sample]=source.matchAll(/^```js\n([\s\S]*?)^```$/gm);
    fs.symlinkSync(path.join(REPO,'tests/cdp/node_modules'),path.join(cwd,'node_modules'));
    fs.writeFileSync(path.join(cwd,'compare.mjs'),sample[1]);
    const migration=await run('node',['compare.mjs'],{cwd,env:{CDP_PORT:String(port)},timeout:15000});
    assert.equal(migration.code,0,migration.stderr||migration.signal);
    assert.equal(migration.stdout.toString(),'1\n1\n');
    console.log('Puppeteer migration passed on reference Chrome');
  } finally { fs.rmSync(cwd,{recursive:true,force:true}); }
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  async function exported(pathname) {
    const response = await fetch(host.url+pathname,{signal:AbortSignal.timeout(3000)});
    assert.equal(response.status,200,pathname);
    return response.text();
  }
  const index = await exported('/llms.txt');
  const full = await exported('/llms-full.txt');
  const paths = ['/',...slugs.map(slug=>slug==='index'?'/docs':'/docs/'+slug)];
  const exportedPages = [...index.matchAll(/\]\((\/docs(?:\/[^)]+)?)\.md\)/g)].map(m=>m[1]);
  assert.deepEqual(exportedPages.sort(),paths.slice(1).sort(),'orphan or missing guide in llms.txt');
  // Leaving a draft out of navigation alone doesn't prevent Fumadocs from
  // publishing it. Compare all routes, including nested guides and references.
  const expected=paths.slice(1).sort();
  const search=JSON.parse(await exported('/api/search'));
  const ids=search.internalDocumentIDStore.internalIdToId;
  assert.deepEqual([...new Set(ids.map(id=>id.split('#')[0]))].sort(),expected,'search index differs from navigation');
  const files=fs.readdirSync(path.resolve(web,'out/docs'),{recursive:true});
  for (const suffix of ['.html','.md']) {
    const routes=files.filter(f=>f.endsWith(suffix)).map(f=>'/docs/'+f.slice(0,-suffix.length));
    assert.deepEqual(routes.sort(),expected.filter(p=>p!=='/docs'),'orphan or missing '+suffix+' route');
  }
  for (const draft of ['mcp','agent']) {
    if (slugs.includes(draft)) continue;
    const title = fs.readFileSync(path.join(REPO,'tools/docs/outlines',draft+'.md'),'utf8').split('\n')[0];
    assert(!full.includes(title) && !index.includes(title),'draft leaked into agent exports');
  }
  for (const route of paths) {
    try {
      const url = host.url+route;
      const response = await page.goto(url,{timeout:15000});
      assert.equal(response.status(),200);
      const reference = await page.evaluate(probe);
      assert(reference.some(([tag,text,visible])=>tag==='H1' && text && visible));
      if (route==='/') assert.deepEqual(reference.filter(([tag])=>tag==='H3'||tag==='LI'),support,
        'landing page differs from docs/SUPPORT.md');
      const r = await run(bin,['eval',url,'--script','('+probe.toString()+')()','--timeout','12000'],{timeout:15000});
      assert.equal(r.code,0,r.error || r.stderr || r.signal);
      assert.deepEqual(JSON.parse(r.stdout),reference);
      if (route!=='/') {
        const slug = route==='/docs' ? 'index' : route.slice('/docs/'.length);
        const md = await exported(route+'.md');
        assert(index.includes(']('+route+'.md)'), 'missing from llms.txt');
        assert(full.includes(md), 'missing or stale in llms-full.txt');
        const source = fs.readFileSync(path.join(docs,slug+'.mdx'),'utf8');
        assert(md.startsWith('# '+source.match(/^title: (.*)$/m)[1]+'\n'));
        if (slug==='about/conformance') {
          // A stale export could agree in both browsers. Check the actual
          // visible rows and Markdown against the measured comparisons too.
          const report=fs.readFileSync(path.join(REPO,'docs/CONFORMANCE.md'),'utf8');
          for(const [name,ratio] of control(report)) {
            const rows=reference.filter(([tag,cells,visible])=>tag==='TR' && visible && cells[0]===name);
            assert.equal(rows.length,1,name+' must appear once');
            assert.deepEqual(rows[0][1],[name,ratio],'stale rendered row: '+name);
            assert(md.includes('| '+name+' | '+ratio+' |'),'stale Markdown row: '+name);
          }
        }
        const samples = s=>[...s.matchAll(/^```\w+\n([\s\S]*?)^```$/gm)].map(m=>m[1]);
        assert.deepEqual(samples(md),samples(source),'Markdown sample changed');
        const displayed = reference.filter(([tag])=>tag==='PRE').map(([,text])=>text);
        const code=samples(source).map(s=>s.slice(0,-1));
        // The web worker's DocsStart component reuses the already-tested
        // landing CLI block on the HTML introduction, outside its MDX.
        if (slug==='index' && fs.existsSync(path.resolve(web,'components/docs-start.tsx'))) {
          const passed=JSON.parse(fs.readFileSync(path.resolve(web,'examples/passed.json')));
          code.unshift(passed.cli+'\n');
        }
        assert.deepEqual(displayed,code,'rendered code differs from sample');
      }
      passed++;
    } catch (e) { console.error(route,String(e).slice(0,600)); }
  }
  console.log(passed+'/'+paths.length+' content comparisons in '+((performance.now()-start)/1000).toFixed(2)+'s');
  if (passed!==paths.length) process.exitCode = 1;
} finally {
  await browser?.close();
  host.close();
}
