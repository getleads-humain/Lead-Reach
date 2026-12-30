// Image comparison off the main thread. Decoding and comparing two pictures
// costs several times what rendering one does, so it decides how long a run takes.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { cut, difference, visual } from './score.mjs';
import { decode, encode } from './png.mjs';

/** Compares, after cutting `got` to at most `crop` ([width, height]), the part Chrome's capture shows. */
function compare({ref, got, exact, crop}) {
  got=Buffer.from(got);
  const extra={};
  if(crop) {
    const image=decode(got), w=Math.min(image.w,crop[0]), h=Math.min(image.h,crop[1]);
    if(w!==image.w || h!==image.h) {
      extra.uncropped=[image.w,image.h];
      extra.cropped=got=encode(cut(image,w,h));
    }
  }
  return {...visual(Buffer.from(ref), got, exact), ...extra};
}

if(!isMainThread) parentPort.on('message', m=>{
  let answer;
  try {answer={value:m.raw?difference(Buffer.from(m.ref), Buffer.from(m.got)):compare(m)};} catch(e) {answer={error:String(e.message||e)};}
  parentPort.postMessage(answer);
});

export class Scorer {
  constructor(n) {this.idle=[]; this.queue=[]; this.all=[]; this.max=n;}
  /** Same answer as `visual(ref, got, exact)`, plus `cropped` and `uncropped` when `crop` cut it. */
  visual(ref, got, {exact=false, crop=null}={}) {return this.ask({ref, got, exact, crop});}
  /** Same answer as `difference(ref, got)`. */
  difference(ref, got) {return this.ask({ref, got, raw:true});}
  ask(m) {return new Promise((ok, no)=>{this.queue.push({m, ok, no}); this.next();});}
  next() {
    while(this.queue.length) {
      let w=this.idle.pop();
      if(!w) {
        if(this.all.length>=this.max) return;
        w=new Worker(fileURLToPath(import.meta.url));
        this.all.push(w);
        w.on('message', a=>{
          const job=w.job; w.job=null; this.idle.push(w);
          if(a.error) job.no(Error(a.error)); else job.ok(a.value);
          this.next();
        });
        w.on('error', e=>{this.all=this.all.filter(x=>x!==w); w.job?.no(e); this.next();});
      }
      const job=this.queue.shift();
      w.job=job;
      w.postMessage(job.m);
    }
  }
  close() {return Promise.all(this.all.map(w=>w.terminate()));}
}

// Full references include horizontal overflow too. Never discard an
// overflow strip, or hide an actual size mismatch, unless Chrome's
// recording limit cut off that axis. PNG IHDR starts at byte 16.
export function captureLimits(p, ref, max) {
  if(p.shot!=='full') return null;
  const limits=[p.width,p.height].map((viewport,i)=>{
    const limit=Math.max(viewport,max);
    return ref.meta.scroll[i]>limit && ref.png.readUInt32BE(16+4*i)===limit ? limit : Infinity;
  });
  return limits.every(x=>x===Infinity)?null:limits;
}
