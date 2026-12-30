// Confirm a missing rendering feature with a counterfactual, not a grep count.
// For each failing page, turn one feature off, in *both* browsers. Count it
// only if Blood is unchanged, Chrome changes, and the two become closer.
import fs from 'node:fs';
import {args,at,fontHash,readJson,writeJson,pool,sha} from './util.mjs';
import {corpus} from '../corpus/corpus.mjs';
import {serve} from './server.mjs';
import {capture,Pool,refDir} from './chrome.mjs';
import {withTimeout} from './cdp.mjs';
import {visual} from './score.mjs';
import {invoke,checkBinary} from './engine.mjs';

const features = {
  grid: [/grid-template\s*[-:]/i,'grid-template-columns:none;grid-template-rows:none;grid-template-areas:none'],
  background: [/background(?:-image)?\s*:[^;}]*?(?:gradient|url)\(/i,'background-image:none'],
  shadow: [/box-shadow\s*:/i,'box-shadow:none'],
  transform: [/(?:^|[;{"\s])(?:transform|rotate|scale|translate)\s*:/i,'transform:none;rotate:none;scale:none;translate:none'],
  filter: [/filter\s*:/i,'filter:none;backdrop-filter:none'],
  mask: [/mask(?:-image)?\s*:/i,'mask-image:none'],
  vertical: [/writing-mode:/i,'writing-mode:horizontal-tb'],
  collapse: [/border-collapse\s*:\s*collapse/i,'border-collapse:separate'],
  script: [/<script\b/i,null]
};
function omit(html,kind) {
  if(kind==='script') return html.replace(/<script\b/gi,'<script type="application/x-lab-disabled"');
  const css=features[kind][1].split(';').map(d=>d+'!important').join(';');
  return html.replace(/<\/head>/i,'<style>*{'+css+'}</style></head>');
}

const a=args();
checkBinary(a);
const dir=a.out, run=readJson(dir+'/results.json');
if(run.suite!=='compare-blood-visual' || !run.viewport || run.fonts!==fontHash()) throw Error('Need visual-only --viewport --keep on this machine');
const pages=new Map(corpus({category:'gen',viewport:run.viewport}).map(p=>[p.id,p]));
const todo=[], bodies=new Map();
for(const row of run.results) {
  if(row.status!=='fail') continue;
  const p=pages.get(row.id);
  if(!p || p.hash!==row.hash) throw Error('different corpus: '+row.id);
  const html=fs.readFileSync(at('corpus',p.path),'utf8');
  for(const [kind,[pattern]] of Object.entries(features)) {
    if(a.only && !a.only.split(',').includes(kind)) continue;
    if(!pattern.test(html) || (kind!=='script' && /<script\b/i.test(html))) continue;
    const variant=omit(html,kind);
    if(variant===html) continue;
    const path=p.path+'?omit='+kind;
    bodies.set(path,variant);
    todo.push({row,kind,p:{...p,path,quiet:60,wait:''}});
  }
}
const server=await serve({mounts:[(_q,res,url)=>{
  const body=bodies.get(url.pathname+url.search);
  if(!body) return false;
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
  res.end(body);
  return true;
}]});
const browsers=new Pool(), results=[];
let done=0;
try {
  await pool(todo,+(a.jobs||4),async({row,p,kind},i,slot)=>{
    const id=p.id,url=server.url(p);
    const r=results[i]={id,kind,confirmed:false};
    try {
      const original=fs.readFileSync(dir+'/'+sha(id)+'.png');
      const blood=await invoke({...a,'visual-only':true},p,url);
      r.unchanged=original.equals(blood.png) || visual(original,blood.png,true).visual===1;
      if(r.unchanged) {
        const ref=fs.readFileSync(refDir(p,run.chrome,run.fonts)+'/ref.png');
        const c=await browsers.use(slot,async b=>{
          if(b.version!==run.chrome) throw Error('Chrome version changed');
          return withTimeout(capture(b,url,p),30000,id);
        });
        if(!c.meta.settled) throw Error('did not settle');
        r.delta=1-visual(ref,c.png).visual;
        r.improvement=visual(c.png,original).visual-row.visual;
        r.confirmed=r.delta>=.001 && r.improvement>=.001;
      }
    } catch(e) {r.error=String(e);}
    if(++done%50===0) console.error('probed '+done+'/'+todo.length);
  });
} finally {await browsers.close();await server.close();}
const ranking=Object.keys(features).map(kind=>{
  const group=results.filter(r=>r.kind===kind);
  const hits=group.filter(r=>r.confirmed).sort((a,b)=>b.improvement-a.improvement);
  return {kind,affected:hits.length,tested:group.length,errors:group.filter(r=>r.error).length,example:hits[0]?.id};
}).sort((a,b)=>b.affected-a.affected);
writeJson(dir+'/triage.json',{commit:run.commit,ranking,results});
console.table(ranking);
