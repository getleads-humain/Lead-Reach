#!/usr/bin/env node
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {Browser, withTimeout} from '../lab/cdp.mjs';
import {cases} from './cases.mjs';

const args = process.argv.slice(2);
const pairedMode = group => /^(?:broken-)?(quirks|standards)$/.exec(group)?.[1];
const width = Number(process.env.LAYOUT_WIDTH || 800);
const flags = process.env.LAYOUT_CHROME_CLAMP ? ["--enable-blink-features=CSSLineClamp"] : [];
const option = key => args.includes(key) ? args[args.indexOf(key)+1] : '';
const probe = process.env.LAYOUT_PROBE || '/tmp/layout-probe';
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'bb-layout-'));
const write = (name,html) => {
  const file = path.join(dir,name);
  fs.writeFileSync(file,html);
  return file;
};
const run = files => execFileSync(probe,files,{encoding:'utf8',timeout:60000,maxBuffer:64000000});
let browser;
try {
  if(args.includes('--bench')) {
    const file = write('ordinary.bench.html','<!doctype html><body style="margin:0;font:16px/20px Arial">' +
      Array.from({length:5000},(_,i)=>`<div>Ordinary words in line number ${i}.</div>`).join(''));
    console.log(run([file]).trim());
  } else {
    const files = args.filter((v,i)=>!v.startsWith('--') && args[i-1]!=='--only' && args[i-1]!=='--shard');
    let all = files.length ? files.map(file=>({id:file, group:'local',html:fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')})) : cases;
    if(option('--only')) all = all.filter(t=>t.id===option('--only') || t.group===option('--only'));
    if(option('--shard')) {
      const [i,n] = option('--shard').split('/').map(Number);
      all = all.filter((_,k)=> k%n===i);
    }
    if(!all.length) throw Error('No matching cases');
    const paths = all.map((t,i)=>write(`${i}.html`,t.html));
    const lines = run(paths).trimEnd().split('\n');
    if(lines.length!==paths.length) throw Error('incomplete probe output');
    const cacheKey = createHash('sha256').update(JSON.stringify([width,all,...flags])).digest('hex');
    const cache = process.env.LAYOUT_CACHE && path.join(process.env.LAYOUT_CACHE,cacheKey+'.json');
    const saved = cache && fs.existsSync(cache) ? JSON.parse(fs.readFileSync(cache)) : null;
    const refs = [];
    if (!saved) browser = await Browser.launch({args:flags});
    let page, frameId;
    async function resetPage() {
      if(page) await page.close();
      page = await browser.page({width,height:600});
      await page.send('Emulation.setDeviceMetricsOverride',{width,height:600,deviceScaleFactor:1,mobile:false});
      await page.send('Network.enable');
      await page.send('Network.setBlockedURLs',{urls:['*']});
      await page.send('Page.enable');
      if(files.length) await page.send('Emulation.setScriptExecutionDisabled',{value:true});
      frameId = (await page.send('Page.getFrameTree')).frameTree.frame.id;
    }
    async function reference(t) {
      await page.send('Page.setDocumentContent',{frameId, html:t.html});
      if (pairedMode(t.group)) {
        const mode=await page.eval('document.compatMode');
        if (mode!==(pairedMode(t.group)==='quirks'?'BackCompat':'CSS1Compat')) throw Error('unexpected mode: '+mode);
      }
      return page.eval(`Array.from(document.querySelectorAll('*'),el=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        return [el.localName,x,y,width,height]
      })`,{awaitPromise:false});
    }
    const groups = new Map(), total = {n:0,ok:0,passed:0};
    console.log('Chrome',saved?.version ?? browser.version);
    let errors=0;
    for(const [i,t] of all.entries()) {
      let want = saved?.rects[i];
      if (!saved) {
        // Don't reuse a Chrome parser/style cache across paired modes.
        if(i%100===0 || (pairedMode(t.group) && all[i-1]?.group!==t.group))
          await withTimeout(resetPage(),5000,t.id);
        try {
          want = await withTimeout(reference(t),3000,t.id);
        } catch(err) {
          console.error('Retrying Chrome reference in a fresh process:',t.id,err.message);
          await browser.close();
          page = null;
          browser = await Browser.launch({args:flags});
          await withTimeout(resetPage(),5000,t.id);
          try {
            want = await withTimeout(reference(t),5000,t.id);
          } catch(e) {
            // Count every engine rectangle as a miss, never as a pass or silent skip.
            console.error('Reference failed:', t.id,e.message);
            want = [];
            await browser.close();
            page = null;
            browser = await Browser.launch({args:flags});
            await withTimeout(resetPage(),5000,t.id);
          }
        }
        refs.push(want);
      }
      if (!want.length) errors++;
      const got = lines[i].trim().split(/\s+/);
      const g = groups.get(t.group) || {n:0,ok:0,passed:0};
      groups.set(t.group,g);
      let pass = true;
      for(let j=0;j<Math.max(want.length,got.length/5);j++) {
        const a = want[j], b = got.slice(j*5,j*5+5);
        const ok = a && b.length===5 && a[0]===b[0] && a.slice(1).every((v,k)=>Math.abs(v-Number(b[k+1]))<=1);
        g.n++; total.n++;
        if(ok) {g.ok++;total.ok++} else {
          pass=false;
          if(args.includes('--verbose')) console.error(t.id,j,'expected',a,'got',b);
        }
      }
      if(pass) { g.passed++; total.passed++ }
    }
    for(const [name,g] of [...groups,['total',total]]) console.log(`${name} ${g.ok}/${g.n} (${(100*g.ok/g.n).toFixed(2)}%)${name==='total'?`; ${g.passed}/${all.length} complete documents`:''}`);
    if (cache && !saved) {
      fs.mkdirSync(path.dirname(cache),{recursive:true});
      fs.writeFileSync(cache,JSON.stringify({version:browser.version,rects:refs}));
    }
    if(errors) console.error('Failed references:',errors);
    if(args.includes('--strict') && (errors || total.n!==total.ok)) process.exitCode=1;
  }
} finally {
  if(browser) await browser.close();
  fs.rmSync(dir,{recursive:true,force:true});
}
