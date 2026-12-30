// One adapter for both suites; BB_BIN may be a wrapper for a different CLI.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {freePort, run} from './util.mjs';
import {RECTS} from './cdp.mjs';

export const extractText = Symbol('text');
// Each part is read on its own, so one missing API doesn't hide what the others say.
export const probe = `(()=>{const o={missing:[]},get=(k,f)=>{try{o[k]=f()}catch(e){o.missing.push(k+': '+e)}};get('title',()=>document.title);get('text',()=>document.body?document.body.innerText:'');get('rects',()=>JSON.parse(${RECTS}));return JSON.stringify(o)})()`;

export function checkBinary(a) {
  const cmd=a.bin || process.env.BB_BIN || 'blood-browser';
  const dirs=cmd.includes('/')?['.']:process.env.PATH.split(':');
  for(const dir of dirs) {
    const candidate=path.resolve(dir,cmd);
    try {
      fs.accessSync(candidate,fs.constants.X_OK);
      if(fs.statSync(candidate).isFile()) {
        a.bin=candidate;
        // Older builds, which `culprit` runs too, refuse options they don't know.
        const help=spawnSync(candidate,['screenshot','--help'],{encoding:'utf8',timeout:10000}).stdout||'';
        a.knows={animations:help.includes('--animations')};
        return;
      }
    } catch {}
  }
  throw Error('Missing executable: '+cmd+' (set --bin or BB_BIN)');
}

export class Failure extends Error {
  constructor(kind,message,ms) {super(message); this.kind=kind; this.ms=ms;}
}

/**
 * `blood-browser serve`: warm page processes, more than twice as fast as one process per page.
 * What it can't tell, a trap's message, comes from repeating that page on the command line.
 */
export class Service {
  static async start(bin,workers) {
    // Each worker may grow to the service's memory limit. Too many of them once took a whole
    // machine down, with the test servers first: keep to what fits at 150 MB each.
    const free=os.freemem()/(1<<20), available=+(/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo','utf8'))?.[1]||0)/1024||free;
    workers=Math.max(4,Math.min(workers,Math.floor(available/150)));
    const s=new Service();
    s.workers=workers;
    s.child=spawn(bin,['serve','--port',String(await freePort()),'--workers',String(workers),'--memory-mb','700','--connections',String(workers*2+16),'--queue',String(workers*4),'--timeout','120000','--allow-private-networks'],{detached:true,stdio:['ignore','ignore','pipe']});
    s.stop=()=>{try {process.kill(-s.child.pid,'SIGKILL');} catch {}};
    process.once('exit',s.stop);
    s.base=await new Promise((ok,no)=>{
      let text='';
      setTimeout(()=>no(Error('the service said nothing for 20 s: '+text)),20000).unref();
      s.child.once('error',no);
      s.child.once('exit',c=>no(Error('the service stopped: '+c+' '+text)));
      s.child.stderr.on('data',d=>{
        if(text===null) return;                // the request log that follows is only drained
        const port=/"event":"listening","port":(\d+)/.exec(text+=d)?.[1];
        if(port) {text=null; ok('http://127.0.0.1:'+port);}
      });
    });
    return s;
  }
  async post(path,body) {
    const t0=performance.now();
    const r=await fetch(this.base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(body.timeout_ms+30000)});
    return {status:r.status,answer:await r.json(),ms:performance.now()-t0};
  }
}

/** Decodes a JSON envelope: from the service or from the command line, they are the same. */
function understand(answer,source,ms) {
  if(source===extractText) {
    const {content,title,status}=answer;
    if(status>=400 || typeof content!=='string') throw new Failure('error','Invalid text envelope',ms);
    return {text:content,title};
  }
  if(source) {
    if(answer.status>=400) throw new Failure('error','document HTTP '+answer.status,ms);
    if(!('data' in answer)) throw new Failure('error','Expected data from eval',ms);
    const value=typeof answer.data==='string'?JSON.parse(answer.data):answer.data;
    return {value,notes:answer.notes||[]};
  }
  const {base64,notes=[],status}=answer;
  if(status>=400) throw new Failure('error','document HTTP '+status,ms);
  const png=Buffer.from(base64||'','base64');
  if(png.toString('latin1',1,4)!=='PNG') throw new Failure('error','Expected PNG in screenshot envelope',ms);
  const errors=notes.filter(l=>/javascript|script[ _]error|uncaught|\w+Error:/i.test(l));
  return {png,ms,errors,notes};
}

/** What to wait for: scripts' own predicates mean nothing to a run that only looks at static pages. */
const waits=(a,p)=>p.wait && !(a['visual-only'] && p.category==='script')?p.wait:'';

/** Screenshot, `extractText` or a script's JSON, for one page. */
export async function invoke(a,p,url,source) {
  if(!a.service) return direct(a,p,url,source);
  const body={url,json:true,timeout_ms:+(a.timeout||20000),width:p.width,height:p.height};
  if(p.dark) body.dark=true;
  if(p.insecure) body.insecure=true;
  if(!source && p.shot==='full') body.full_page=true;
  if(!source && p.animations && a.knows?.animations) body.animations=p.animations;
  if(waits(a,p)) body.wait_function=waits(a,p);
  if(source && source!==extractText) body.script=source;
  if(p.category==='script') body.delay_ms=500;
  const {status,answer,ms}=await a.service.post(source===extractText?'/v1/text':source?'/v1/evaluate':'/v1/screenshot',body);
  if(status===200) return understand(answer,source,ms);
  const {code='',message=''}=answer.error||{};
  if(status===504 || code==='timeout') throw new Failure('timeout',message,ms);
  if(/crash/.test(code) || /crash|ended by|exited/.test(message)) {
    // The same page again, alone, for the trap's message.
    const again=await direct(a,p,url,source).then(()=>null,e=>e);
    throw new Failure('crash',again?.kind==='crash'?again.message:'only in the service: '+message,ms);
  }
  throw new Failure('error',code+': '+message,ms);
}

/** The same through one process of its own. */
export async function direct(a,p,url,source) {
  const cmd=a.bin || process.env.BB_BIN || 'blood-browser', textOnly=source===extractText, limit=+(a.timeout||20000);
  const argv=[textOnly?'text':source?'eval':'screenshot','--json','--timeout',String(limit),'--width',String(p.width),'--height',String(p.height)];
  if(p.dark) argv.push('--dark');
  if(p.insecure) argv.push('--insecure');
  if(!source && p.shot==='full') argv.push('--full-page');
  if(!source && p.animations && a.knows?.animations) argv.push('--animations',p.animations);
  if(waits(a,p)) argv.push('--wait-function',waits(a,p));
  if(source && !textOnly) argv.push('--script',source);
  if(p.category==='script') argv.push('--delay-ms','500');
  argv.push(url);
  // The engine must end by itself in time. Only one that doesn't is killed.
  const r=await run(cmd,argv,{timeout:limit+3000});
  const message=(r.error||r.stderr||r.signal||'exit '+r.code).slice(0,600);
  if(r.timedOut) throw new Failure('timeout','killed: ignored its own time limit',r.ms);
  if(r.code===5) throw new Failure('timeout',message,r.ms);
  if(r.signal || r.code===101 || /blood trap:|worker failed:/.test(r.stderr)) throw new Failure('crash',message,r.ms);
  if(r.code!==0) throw new Failure('error',message,r.ms);
  let answer;
  try {answer=JSON.parse(r.stdout);} catch {throw new Failure('error','Expected a JSON envelope',r.ms);}
  return understand(answer,source,r.ms);
}
