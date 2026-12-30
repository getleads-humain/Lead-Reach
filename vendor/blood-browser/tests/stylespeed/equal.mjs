// Differential render gate. Run via tests/stylespeed/equal (no external network).
// Only counts reach stdout. Keep rendered outputs in memory.
import {generate} from '../corpus/generate.mjs';
import {serve} from '../lab/server.mjs';
import {run,sha} from '../lab/util.mjs';
import {decode} from '../lab/png.mjs';
import {fileURLToPath} from 'node:url';

const [mode, before, after, jobs='3', check] = process.argv.slice(2);
if (!['generated','generated-static'].includes(mode) || !before || !after) process.exit(2);
const exact = mode.endsWith('-static');
const server = await serve();
const pages = generate().pages;
const fields = ['markdown','text','links','html','pixels'];
if(exact)fields.push('png','payload');
const counts=()=>Object.fromEntries(fields.map(x=>[x,0]));
const drift=counts(),stable=counts(),baselineVariation=counts(),candidateVariation=counts();
let repeated=0;
let failed=0, matched=0, next=0;
const script='JSON.stringify(Array.from(document.links,a=>[a.href,a.textContent]))';
async function output(bin,args) {
  const r=await run(fileURLToPath(new URL('./limit-data.sh',import.meta.url)),[bin,...args],
    {cap:256<<20,timeout:90000});
  if(r.code!==0||r.signal||r.timedOut)throw Error();
  return r.stdout;
}

// Neither page scripts nor a caller script. Run the real links command,
// and compare the encoded screenshot as well as decoded pixels. The
// render payload excludes command diagnostics and transport metadata.
async function staticOutput(bin,p) {
  const args=['--no-js','--seed','17','--timeout','60000','--wait-until','load',
    '--viewport',p.width+'x'+p.height,'--clock-ms','1672531200000'];
  if(p.dark)args.push('--dark');
  const renderArgs=['render','--outputs','screenshot,html,markdown,text','--json',...args];
  if(p.shot==='full')renderArgs.push('--full-page');
  const url=server.url(p);
  const m=JSON.parse(await output(bin,[...renderArgs,url])).data;
  for(const key of ['markdown','text','html'])if(typeof m[key]!=='string')throw Error();
  const links=await output(bin,['links',...args,url]);
  const png=Buffer.from(m.screenshot.base64,'base64');
  const {data}=decode(png);
  return {markdown:m.markdown,text:m.text,html:m.html,links,png,
    pixels:data,payload:JSON.stringify(m)};
}
const same=(x,y)=>Buffer.isBuffer(x)?x.equals(y):x===y;

async function render(bin,p) {
  if(exact)return staticOutput(bin,p);
  const args=['render','--outputs','screenshot,html,markdown,text,data','--script',script,
    '--json','--seed','17','--timeout','60000','--wait-until','load'];
  args.push('--viewport',p.width+'x'+p.height,'--clock-ms','1672531200000');
  if(p.dark)args.push('--dark');
  args.push(server.url(p));
  const m=JSON.parse(await output(bin,args)).data;
  const {w,h,data}=decode(Buffer.from(m.screenshot.base64,'base64'));
  if(typeof m.markdown!=='string'||typeof m.text!=='string'||typeof m.html!=='string'||
     !Array.isArray(JSON.parse(m.data)))throw Error();
  return {markdown:sha(m.markdown),text:sha(m.text),links:sha(m.data),html:sha(m.html),
          pixels:w+'x'+h+':'+sha(data)};
}
async function worker() {
  while(next<pages.length){
    const p=pages[next++];
    try {
      const a=await render(before,p);
      const b=await render(after,p);
      const differences=fields.filter(k=>!same(a[k],b[k]));
      for(const k of differences)drift[k]++;
      if(!differences.length)matched++;
      else if(check==='repeat'){
        const c=await render(after,p);
        const d=await render(before,p);
        repeated++;
        for (const k of fields) {
          if(!same(a[k],d[k]))baselineVariation[k]++;
          if(!same(b[k],c[k]))candidateVariation[k]++;
          if(!same(a[k],b[k]) && same(a[k],d[k]) && same(b[k],c[k]))stable[k]++;
        }
      }
    } catch { failed++; }
  }
}
if(!pages.length || !(+jobs>=1))process.exit(2);
await Promise.all(Array.from({length:Math.min(+jobs,8)},worker));
await server.close();
console.log({inputs:pages.length,matched,failed,drift});
if(check==='repeat')console.log({repeated,stable,baselineVariation,candidateVariation});
// A rerun is diagnostic, not an exemption from equality.
if(matched!==pages.length)process.exitCode=1;
