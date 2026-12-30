// Exact differential, generated inputs only. No recordings or live URLs.
// node tests/page/settle-corpus.mjs BEFORE AFTER [jobs] [--freeze-probe | --no-js]
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {generate} from '../corpus/generate.mjs';
import {serve} from '../lab/server.mjs';

const exec=promisify(execFile), hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const [before,after,jobs='4']=process.argv.slice(2).filter(s=>!s.startsWith('--'));
const noJS=process.argv.includes('--no-js');
if (!after) throw Error('expected two executable paths');
const pages=generate().pages, site=await serve();
import {script} from './settle-probe.mjs';
// Secondary diagnostic for continuously animated pages. The screenshot
// is first. Compare geometry at an identical animation time afterwards.
const probe=process.argv.includes('--freeze-probe')?
  '(()=>{for(const a of document.getAnimations()){a.pause();a.currentTime=0}return '+script+'})()':script;
async function capture(bin,page,kind) {
  const visual=kind==='visual', links=kind==='links';
  const args=[links?'links':'render',site.url(page),'--json','--width',String(page.width),
    '--height',String(page.height),'--timeout','25000'];
  if(noJS) args.push('--no-js','--clock-ms','1800000000000','--seed','static-corpus');
  else args.push('--timings');
  if (page.dark) args.push('--dark');
  if (!links) args.push('--outputs',visual?(noJS?'screenshot':'screenshot,data'):'markdown,text,html');
  if (visual) {
    if(!noJS) args.push('--script',probe);
    if (page.shot==='full') args.push('--full-page');
  }
  const {stdout}=await exec(bin,args,{timeout:33000,maxBuffer:64<<20,encoding:'buffer'});
  // Static gate: no in-page probe, normalization, field selection or
  // tolerance. Compare the entire CLI response including PNG bytes.
  if(noJS) return {[kind]:createHash('sha256').update(stdout).digest('hex')};
  const result=JSON.parse(stdout),d=result.data;
  if (links) return {links:hash(d)};
  if (!visual) return {markdown:hash(d.markdown),text:hash(d.text),html:hash(d.html)};
  if (!Array.isArray(d.data)) throw Error('no geometry');
  return {png:hash(d.screenshot.base64),rects:hash(d.data.map(x=>x[0])),styles:hash(d.data.map(x=>x[1]))};
}
let next=0, failed=0, unstable=0;
const counts={};
async function run(){
  while(next<pages.length){
    const i=next++, page=pages[i];
    for(const kind of ['visual','text','links']){
      try{
        const a=await capture(before,page,kind),b=await capture(after,page,kind);
        if(Object.keys(a).some(k=>a[k]!==b[k])){
          const c=await capture(before,page,kind),d=await capture(after,page,kind);
          for(const k of Object.keys(a)) if(a[k]!==b[k]){
            const varied=a[k]!==c[k]||b[k]!==d[k];
            console.log(page.id,k,varied?'unstable':'different');
            if(varied) unstable++;
          }
        }
        for(const k of Object.keys(a)){
          counts[k]??=0;
          if(a[k]===b[k]) counts[k]++; else failed++;
        }
      }catch(e){++failed;console.log(page.id,kind,'error',e.code??e.message.slice(0,40));}
    }
    if ((i+1)%200===0) console.log(i+1,'started');
  }
}
try {
  await Promise.all(Array.from({length:Number(jobs)},run));
  console.log({pages:pages.length,identical:counts,failed,unstable});
  if(failed) process.exitCode=1;
} finally { await site.close() }
