import { decode } from './png.mjs';

// Composite on white before measuring luminance and two chroma components.
function opaque({data}) {
  for (let i=0; i<data.length; i+=4) if (data[i+3]!==255) {
    for(let k=i;k<i+3;k++) data[k]=255-Math.round((255-data[k])*data[i+3]/255);
  }
  return data;
}
function distance(a,b,i) {
  const r=a[i]-b[i], g=a[i+1]-b[i+1], blue=a[i+2]-b[i+2];
  const y=.299*r+.587*g+.114*blue, u=.492*(blue-y), v=.877*(r-y);
  return y*y+.6*(u*u+v*v);
}

// Ignore modest coverage changes only if both pixels are between the same
// two stable neighbours. Never move a solid edge to make two pages agree.
function edge(a,b,i,stride) {
  let high=false,low=false;
  const lum=j=>a[j]*.299+a[j+1]*.587+a[j+2]*.114;
  const y=lum(i), z=b[i]*.299+b[i+1]*.587+b[i+2]*.114;
  for(let row=-stride;row<=stride;row+=stride) for(let x=-4;x<=4;x+=4) {
    const j=i+row+x;
    if(distance(a,b,j)>100) continue;
    const c=lum(j);
    high ||= c>Math.max(y,z)+4;
    low ||= c<Math.min(y,z)-4;
  }
  return high && low;
}
// Optionally mark the very same mismatches for spatial diagnostics. The
// mask is row-major, one byte per pixel; the caller provides a zeroed buffer.
export function visual(ref, got, exact=false, mask=null) {
  const A=decode(ref), B=decode(got);
  if(exact) return {visual:Number(A.w===B.w && A.h===B.h && A.data.equals(B.data))};
  // Pictures of different sizes never pass (see `size`), but their score still says how much
  // agrees: what only one of them has counts as changed.
  if(A.w!==B.w || A.h!==B.h) {
    const size=[[A.w,A.h],[B.w,B.h]], w=Math.min(A.w,B.w), h=Math.min(A.h,B.h);
    const union=A.w*A.h+B.w*B.h-w*h;
    const r=w && h?compare(cut(A,w,h),cut(B,w,h)):{changed:0,antialias:0}, changed=r.changed+union-w*h;
    return {visual:1-changed/union,changed,antialias:r.antialias,size};
  }
  const r=compare(A,B,mask);
  return {visual:1-r.changed/(A.w*A.h),...r};
}
export function cut({w,h,data},cw,ch) {
  if(w===cw && h===ch) return {w,h,data};
  const out=Buffer.alloc(cw*ch*4);
  for(let y=0;y<ch;y++) data.copy(out,y*cw*4,y*w*4,(y*w+cw)*4);
  return {w:cw,h:ch,data:out};
}
function compare(A,B,mask=null) {
  const a=opaque(A), b=opaque(B), stride=A.w*4;
  let changed=0, antialias=0;
  for(let i=0;i<a.length;i+=4) {
    const d=distance(a,b,i);
    if(d<=144) continue;
    if(d<4096 && i>=stride && i<a.length-stride && i%stride>=4 && i%stride<stride-4 && edge(a,b,i,stride)) antialias++;
    else {changed++; if(mask) mask[i/4]=1;}
  }
  return {changed,antialias};
}

/** What WPT's fuzzy matching counts: the largest channel difference, and the pixels that differ at all. */
export function difference(ref, got) {
  const A=decode(ref), B=decode(got);
  if(A.w!==B.w || A.h!==B.h) return {max:255,pixels:Math.max(A.w*A.h,B.w*B.h)};
  let max=0, pixels=0;
  for(let i=0;i<A.data.length;i+=4) {
    const d=Math.max(Math.abs(A.data[i]-B.data[i]),Math.abs(A.data[i+1]-B.data[i+1]),Math.abs(A.data[i+2]-B.data[i+2]),Math.abs(A.data[i+3]-B.data[i+3]));
    if(d) {pixels++; if(d>max) max=d;}
  }
  return {max,pixels};
}

// Multiset Dice on overlapping character trigrams; linear on huge pages,
// including those with no word breaks. Preserve repetitions and case.
export function textSimilarity(x,y) {
  // The lab's own port shows where a page prints its address, and changes from run to run.
  const norm=s=>s.replace(/(\.localhost|127\.0\.0\.1):\d+/g,'$1').normalize('NFC').trim().replace(/\s+/gu,' ');
  const a=norm(x), b=norm(y);
  if(a===b) return 1;
  if(!a || !b) return 0;
  const n=Math.min(3,a.length,b.length), counts=new Map();
  for(let i=n;i<=a.length;i++) {
    const key=a.slice(i-n,i);
    counts.set(key,(counts.get(key)||0)+1);
  }
  let common=0;
  for(let i=n;i<=b.length;i++) {
    const key=b.slice(i-n,i), count=counts.get(key);
    if(count) {common++; counts.set(key,count-1);}
  }
  return 2*common/(a.length+b.length-2*n+2);
}

export function agreement(a,b) {
  const rects=new Map(b.map(r=>[r[0],r]));
  let good=0;
  for(const [path,...xywh] of a) {
    const r=rects.get(path);
    if(r && xywh.every((x,j)=>Math.abs(x-r[j+1])<=1)) good++;
  }
  return !a.length && !b.length ? 1 : good/Math.max(a.length,b.length);
}
// Fixtures may throw on purpose. Match exception classes with multiplicity,
// not host-specific stack locations. Missing an expected error also fails.
const signature=xs=>JSON.stringify(xs.map(e=>e.match(/\b\w*Error\b/)?.[0]||e.split('\n')[0]).sort());

/** Every check on its own. `v` is the visual result; a part the candidate couldn't report fails its check. */
export function score(ref,got,v) {
  const text=typeof got.text==='string'?textSimilarity(ref.text,got.text):null;
  const rects=got.rects?agreement(ref.meta.rects,got.rects):null;
  const checks={visual:v.visual>=.99 && !v.size, text:text!==null && text>=.99, rects:rects!==null && rects>=.95,
    title:got.title===ref.meta.title, errors:signature(got.errors)===signature(ref.meta.errors)};
  return {...v,text,rects,checks,errors:got.errors,referenceErrors:ref.meta.errors,pass:Object.values(checks).every(Boolean)};
}
