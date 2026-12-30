// Select self-contained, static HTML reftests at the lab's pinned revision.
// Measure Chrome geometry and optionally render single-match HTML pairs in Blood.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
const pin = JSON.parse(fs.readFileSync(new URL('../lab/wpt.json',import.meta.url))).commit;
const root = process.env.WPT || path.join(os.homedir(),'.cache/layout-wpt');
const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8',timeout:180000}).trim();
const suites = ['css-grid','css-tables','CSS2','css-flexbox','css-sizing','css-position',
  'css-overflow','css-multicol','css-text','css-writing-modes','css-inline','css-lists'];
if(process.argv.includes('--fetch')) {
  fs.mkdirSync(root,{recursive:true});
  if(!fs.existsSync(path.join(root,'.git'))) {
    git('init','-q');
    git('remote','add','origin','https://github.com/web-platform-tests/wpt.git');
  }
  git('fetch','--depth=1','--filter=blob:none','origin',pin);
  git('sparse-checkout','set','--cone','css/reference',...suites.map(s=>'css/'+s));
  git('checkout','-q','--detach',pin);
}
if(git('rev-parse','HEAD')!==pin || git('status','--porcelain')) throw Error('Need clean WPT '+pin);
const read = f=>fs.readFileSync(f,'utf8').replace(/<!--[\s\S]*?-->/g, ' ');
const standalone = src=>!/<(script|iframe|img|object|video|embed|canvas)\b|\bon\w+\s*=|@import|url\(|ahem|rel\s*=\s*['"]?stylesheet|http-equiv|animation:|transition:/i.test(src);
for(const suite of suites) {
  if(process.env.SUITES && !process.env.SUITES.split(',').includes(suite)) continue;
  const dir = path.join(root,'css',suite);
  const files = fs.readdirSync(dir,{recursive:true}).sort().filter(f=>{
    if(!f.endsWith('.html') || /manual|crash|(-|\/)ref|tentative|print|\.sub\.|\.https\./i.test(f)) return false;
    const source = read(path.join(dir,f));
    return /<link\b[^>]*\brel\s*=\s*['"]?match\b/i.test(source) && standalone(source);
  });
  const n = Math.min(Number(process.env.LIMIT||100),files.length);
  const selected = Array.from({length:n},(_,i)=>path.join(dir,files[Math.floor(i*files.length/n)]));
  console.log(`${suite}: ${n} of ${files.length} eligible reftests (${pin})`);
  if(!n) continue;
  if(!process.argv.includes("--pixels-only")) execFileSync(process.execPath,[new URL('./compare.mjs',import.meta.url).pathname,...selected,...process.argv.slice(2).filter(x=>!['--fetch','--pixels','--pixels-only'].includes(x))],{stdio:'inherit',timeout:180000});
  if(process.argv.includes('--pixels') || process.argv.includes('--pixels-only')) {
    // Only self-contained HTML pairs. Do not feed XML or network-dependent
    // references to an HTML-only probe. Use exact RGBA, not an AA tolerance.
    const pairs = [];
    for(const f of selected) {
      const links = [...read(f).matchAll(/<link\b[^>]*>/ig)].map(m=>m[0])
        .filter(l=>/\brel\s*=\s*['"]?(mis)?match\b/i.test(l));
      if(links.length!==1) continue;
      const href = /\bhref\s*=\s*['"]?([^\s'">]+)/i.exec(links[0])?.[1];
      if(!href?.endsWith('.html')) continue;
      const ref = href.startsWith('/') ? path.resolve(root,'.'+href) : path.resolve(path.dirname(f),href);
      if(!ref.startsWith(root+'/') || !fs.existsSync(ref) || !standalone(read(ref))) continue;
      pairs.push([f,ref]);
    }
    let passed=0,errors=0;
    function compare(batch) {
      let lines;
      try {
        lines=execFileSync(process.env.LAYOUT_PROBE||'/tmp/layout-probe',batch.flat(),{
          env:{...process.env,LAYOUT_PAIRS:'1'},encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']
        }).trim().split('\n');
        if(lines.length!==batch.length) throw Error('short batch');
      } catch(e) {
        if(batch.length>1) {
          const mid=batch.length>>1;
          compare(batch.slice(0,mid)); compare(batch.slice(mid)); return;
        }
        console.error('error',batch[0][0],e.stderr?.slice(0,200));
        errors++; return;
      }
      lines.forEach((v,i)=>{
        if(v==='match') passed++;
        else if(process.argv.includes('--verbose')) console.error('differ',batch[i][0]);
      });
    }
    for(let i=0;i<pairs.length;i+=100) compare(pairs.slice(i,i+100));
    console.log('pixel pairs',passed+'/'+pairs.length,'errors',errors);
    if(process.argv.includes('--strict') && passed!==pairs.length) process.exitCode=1;
  }
}
