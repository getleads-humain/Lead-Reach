// Explain, never rescore, visual misses. Associate changed pixels with the
// Chrome region underneath. This doesn't establish what caused the change.
import fs from 'node:fs';
import {args,readJson,writeJson,quantile} from '../lab/util.mjs';
import {root} from './chrome.mjs';
import {visual} from '../lab/score.mjs';
import {decode} from '../lab/png.mjs';

const kinds=['outside','background','img','canvas','video','iframe','button','input','svg','text'];
function luma(data){
  const v=new Uint8Array(data.length/4);
  for(let i=0;i<v.length;i++)v[i]=(data[i*4]+data[i*4+1]*2+data[i*4+2])>>2;
  return v;
}

// Pearson correlation of a uniformly sampled text fragment. Textureless
// regions don't count. Reject weak matches or negligible improvements.
export function offset(a,b,w,h,[x,y,r,d]){
  const n=(r-x)*(d-y);
  if(n<180||r-x<15||d-y<6||d-y>70)return;
  const step=Math.max(1,Math.floor(n/220));
  const points=[],values=[];
  let sum=0,sq=0;
  for(let j=0;j<n;j+=step){
    const i=(y+Math.floor(j/(r-x)))*w+x+j%(r-x);
    points.push(i);values.push(a[i]);sum+=a[i];sq+=a[i]*a[i];
  }
  const m=points.length,v=sq-sum*sum/m;
  if(v<144*m)return;
  function corr(shift){
    let u=0,q=0,c=0;
    for(let i=0;i<m;i++){
      const z=b[points[i]+shift];
      u+=z;q+=z*z;c+=z*values[i];
    }
    const varB=q-u*u/m;
    return varB<144*m?0:(c-sum*u/m)/Math.sqrt(v*varB);
  }
  const zero=corr(0);
  if(zero>=.94)return 'aligned';
  let best=zero,dx=0,dy=0;
  for(let j=Math.max(-12,-y);j<=Math.min(12,h-d);j++){
    for(let i=Math.max(-12,-x);i<=Math.min(12,w-r);i++){
      const score=corr(j*w+i);
      if(score>best || (score===best && i*i+j*j<dx*dx+dy*dy)){ best=score;dx=i;dy=j; }
    }
  }
  if(best<.88||best-zero<.1)return 'unmatched';
  return dx===0?(Math.abs(dy)===1?'y1':'y'):dy===0?'x':'xy';
}

export function classify(ref,got,regions){
  const {w,h,data}=decode(ref);
  const a=luma(data),b=luma(decode(got).data);
  const mask=new Uint8Array(w*h),labels=new Uint32Array(w*h);
  const score=visual(ref,got,false,mask);
  if(score.size)throw Error('viewport mismatch');
  const boxes=[['outside',0,0,w,h]];
  for(const [kind,l,t,r,d] of [...regions].sort((a,b)=>kinds.indexOf(a[0])-kinds.indexOf(b[0]))){
    const x=Math.max(0,l),y=Math.max(0,t),right=Math.min(r,w),bottom=Math.min(d,h);
    if(right<=x||bottom<=y)continue;
    const id=boxes.push([kind,x,y,right,bottom])-1;
    for(let j=y;j<bottom;j++)labels.fill(id,j*w+x,j*w+right);
  }
  const changed=new Uint32Array(boxes.length);
  for(let i=0;i<labels.length;i++)if(mask[i])changed[labels[i]]++;
  const hits={},shift={};
  for(let i=0;i<changed.length;i++){
    const [kind,...box]=boxes[i],n=changed[i];
    if(n===0)continue;
    hits[kind]=(hits[kind]||0)+n;
    if(kind!=='text')continue;
    const s=(n>=20&&offset(a,b,w,h,box))||'skipped';
    shift[s]=(shift[s]||0)+n;
  }
  return {...score,hits,shift};
}

function report(tag,rows){
  const totals={},tops={};
  for(const row of rows){
    const largest=Object.keys(row.hits).sort((a,b)=>row.hits[b]-row.hits[a])[0];
    tops[largest]=(tops[largest]||0)+1;
    for(const [k,n] of Object.entries({...row.hits,...row.shift}))totals[k]=(totals[k]||0)+n;
  }
  const N=rows.reduce((s,r)=>s+r.changed,0);
  const pct=Object.fromEntries(Object.entries(totals).map(([k,n])=>[k,+(100*n/N).toFixed(1)]));
  console.log({tag,n:rows.length,N,tops,pct,medianText:quantile(rows.map(r=>(r.hits.text||0)/r.changed),.5)});
}
if(process.argv[1]===new URL(import.meta.url).pathname){
  const opt=args(),dir=root+'/'+opt._[0],rows=[];
  for(const r of readJson(dir+'/results.json')){
    if(r.visual==null||r.visual>=.99) continue;
    // The region mask requires a shared pixel grid.
    if(r.size){console.warn('Skipping viewport mismatch: '+r.id);continue;}
    const key=opt.geometry?readJson(root+'/'+opt.geometry+'/'+r.id+'/result.json',{}).key:r.key;
    const g=readJson(root+'/regions/'+key+'/geometry.json',null);
    if(!g)continue;
    const ref=fs.readFileSync(root+'/refs/'+r.id+'-'+r.key+'/ref.png');
    const got=fs.readFileSync(dir+'/'+r.id+'/got.png');
    const control=visual(ref,fs.readFileSync(root+'/regions/'+key+'/control.png')).visual;
    const result=classify(ref,got,g.regions);
    if(result.changed!==r.changed)throw Error('score drift: '+r.id);
    rows.push({id:r.id,control,equal:r.equal,...result});
  }
  writeJson(dir+'/residual.json',rows);
  report('all misses with geometry',rows);
  const near=rows.filter(r=>r.visual>=.95);
  report('95–99%',near);
  report('95–99% stable Chrome',near.filter(r=>r.control>=.995));
}
