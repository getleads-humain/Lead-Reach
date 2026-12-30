// Inventory only. Never fetch a URL discovered in a checkout. New public
// destinations or blocks need explicit review, an offline test and a live one.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {REPO} from '../lab/util.mjs';

export const examples=path.join(REPO,'apps/web/examples');
export const files={cli:'cli.sh',playwright:'playwright.mjs',puppeteer:'puppeteer.mjs',
  selenium:'selenium-page.py',mcp:'mcp.sh'};

function publicHosts(code) {
  const hosts=[];
  // Include bare destinations in CLI jobs as well as URLs inside client code.
  const literals=/\b(?:https?|wss?):\/\/([^\s/'"`<>?#:]+)|\b(example\.com)\b|\bblood-browser\s+\w+\s+["']?((?:[\w-]+\.)+[a-z]{2,})(?=[/'"\s]|$)/gi;
  for(const [,url,example,bare] of code.matchAll(literals)) {
    const host=(url||example||bare).toLowerCase();
    if(host.startsWith('$')||host.startsWith('{')||host.startsWith('[')) continue;
    if(!url && !example && /\.(?:js|json|png|pdf|txt|csv|md)$/.test(host)) continue;
    if(!['127.0.0.1','localhost'].includes(host) && !host.endsWith('.test')) hosts.push(host);
  }
  return hosts;
}

export function inventory() {
  assert.deepEqual(publicHosts('blood-browser text sample.org/article'),['sample.org']);
  assert.deepEqual(publicHosts('https://sample.org/path?q=1 http://localhost/ https://a.test/'),['sample.org']);
  const docs='apps/web/content/docs';
  const pages=fs.readdirSync(path.join(REPO,docs),{recursive:true}).filter(f=>f.endsWith('.mdx')).map(f=>docs+'/'+f);
  const hits=[];
  for(const page of [...pages,'README.md','docs/examples.md']) {
    const source=fs.readFileSync(path.join(REPO,page),'utf8');
    const blocks=[...source.matchAll(/^```(sh|bash|js|python)\n([\s\S]*?)^```$/gm)];
    blocks.forEach(([,lang,code],i)=>{
      for(const host of publicHosts(code)) hits.push([page,i+1,lang,host].join(':'));
    });
  }
  // tests/docs/oneline runs the install lines, tests/docs/readme every line of the README.
  // packaging/npm/test and packaging/docker/test.sh run the npx and Docker lines of the install page.
  const live=hits.filter(hit=>!/^(README\.md:.*:(example\.com|raw\.githubusercontent\.com)|.*\/install\.mdx:.*:(example\.com|raw\.githubusercontent\.com))$/.test(hit));
  assert.deepEqual(live.sort(),['agent','saved-scripts'].map(name=>docs+'/'+name+'.mdx:1:sh:example.com'),
    'review public docs samples in tests/docs/live.mjs');
  const passed=JSON.parse(fs.readFileSync(path.join(examples,'passed.json'),'utf8'));
  assert.deepEqual(Object.keys(passed).sort(),Object.keys(files).sort());
  for(const [id,file] of Object.entries(files)) {
    const source=fs.readFileSync(path.join(examples,file),'utf8');
    assert.equal(source.trim(),passed[id],'stale landing sample: '+id);
    assert.deepEqual(publicHosts(source),Array(id==='cli'?5:1).fill('example.com'),file);
    assert(!source.includes('h1'),'do not assume the public site has an h1: '+id);
  }
}
