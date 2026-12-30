import fs from 'node:fs';
import {corpus} from '../tests/corpus/corpus.mjs';
import {refDir} from '../tests/lab/chrome.mjs';
import {run,writeJson} from '../tests/lab/util.mjs';
import {decode,encode} from '../tests/lab/png.mjs';
import {visual} from '../tests/lab/score.mjs';
import {audit,parser} from './markdown.mjs';
export {words} from './markdown.mjs';
import {bins,names} from './browsers.mjs';

// Fixed by subject, not measured success or speed. The first three form the
// progress sample: plain text, an article, and synchronous DOM construction.
export const ids=[
  'text/font-liberation-sans-16','site-article/1-en-1440','script/create-elements',
  'box/border-solid-5','position/fixed-0','flex/justify-flex-start-row',
  'grid/columns-1fr-1fr-1fr-n11','background/gradient-1-auto','color/rebeccapurple',
  'effects/transform-0-center','table/collapse-auto-auto','i18n/en-article',
  'encoding/windows-1252','form/input-text','svg/shapes','image/format-photo1-jpg',
  'selector/p-first-child','cascade/rules-0','broken/case-1-p-a-div-b-p-c-div',
  'quirks/layout-none','site-news/1-ja-390','site-docs/0-ar-390','site-shop/1-zh-390',
  'site-dashboard/2-en-768','site-gallery/0-en-1280','site-login/1-en-1440',
  'site-chat/0-en-1280','script/events','script/fetch-json','script/modules',
  'script/geometry','huge/paragraphs-1000','huge/table-3000','huge/grid-10000'
].map(id=>'gen/'+id).concat(['react','vue','svelte','angular','next','nuxt'].map(n=>'apps/'+n+'/latest'));

export function select(server,quick) {
  const pages=corpus();
  return (quick?ids.slice(0,3):ids).map(id=>{
    const p=pages.find(p=>p.id===id);
    if(!p) throw Error('missing fixture '+id+'; run bench/setup.sh');
    if(p.dark || p.host) throw Error('unexpected fixture options '+id);
    return {...p,url:server.url(p)};
  });
}

export function exclusion(row) {
  if(row.pass) return undefined;
  if(row.status!=='fail') return row.status+': '+row.message;
  if(row.checks) return 'lab mismatch: '+Object.keys(row.checks).filter(k=>!row.checks[k]).join(', ');
  return 'lab mismatch: '+['visual','text','rects','title'].map(k=>k+'='+row[k]).join(', ')+', JS errors='+row.errors.length;
}

export async function compare(pages,out,quick) {
  const r=await run('tests/run',['compare','--bin',bins.blood,'--only',pages.map(p=>p.id).join(','),
    '--jobs',quick?'2':'4','--timeout',quick?'5000':'30000','--worst','0','--out',out+'/lab'],{timeout:quick?60000:1800000});
  if(r.code!==0) throw Error('lab failed: '+r.stderr.slice(-500));
  const lab=JSON.parse(r.stdout);
  if(!lab.chrome.includes('151.0.7922.108')) throw Error('wrong Chrome reference');
  const results=pages.map(p=>{
    const row=lab.results.find(x=>x.id===p.id);
    if(!row || row.hash!==p.hash) throw Error('lab manifest mismatch '+p.id);
    const reason=exclusion(row);
    return {id:p.id,pass:row.pass,reason};
  });
  // --only matches substrings. Store the unmodified verdict, but use only exact IDs above.
  writeJson(out+'/compare.json',lab);
  return {lab,results};
}

export function viewportCrop(png,p) {
  const {w,h,data}=decode(png);
  if(w<p.width || h<p.height) throw Error('invalid reference dimensions');
  if(w===p.width && h===p.height) return png;
  // Full captures may overflow horizontally. Use the actual source stride.
  const cropped=Buffer.alloc(p.width*p.height*4);
  for(let y=0;y<p.height;y++) data.copy(cropped,y*p.width*4,y*w*4,(y*w+p.width)*4);
  return encode({w:p.width,h:p.height,data:cropped});
}

function reference(p,lab) {
  const dir=refDir(p,lab.chrome,lab.fonts);
  return {png:viewportCrop(fs.readFileSync(dir+'/ref.png'),p),text:fs.readFileSync(dir+'/ref.txt','utf8')};
}

// A valid image does not imply useful text. Don't suppress a successful
// screenshot of (for example) a graphic just because there is no Markdown.
export function decide(gate) {
  const visualFailures=names.filter(n=>!(gate.checks[n].visual>=.99));
  if(visualFailures.length) {
    gate.reason='load-time screenshot mismatch: '+visualFailures.join(', ');
    return;
  }
  gate.pass=true;
  if(gate.audit.reason) gate.noMarkdown=gate.audit.reason;
}

export async function preflight(p,drivers,lab) {
  const gate={id:p.id,pass:false,checks:{}};
  const outputs={};
  parser();
  try {
    const ref=lab?reference(p,lab):{text:'Local news The library opens at nine on Monday.'};
    for(const n of ['chrome','shell','blood']) {
      const png=await drivers[n](p,'screenshot');
      ref.png??=png;
      gate.checks[n]={visual:visual(ref.png,png).visual};
      outputs[n]={screenshot:png};
    }
    for(const n of names) {
      try {
        outputs[n].markdown=await drivers[n](p,'markdown');
        gate.checks[n].bytes=outputs[n].markdown.length;
      } catch(e) {
        gate.checks[n].markdownError=e.message.slice(0,100);
        outputs[n].markdown=Buffer.alloc(0);
      }
    }
    gate.audit=audit(ref.text,outputs);
    decide(gate);
  } catch(e) {gate.reason='preflight: '+e.message.slice(0,180);}
  return {gate,outputs};
}
