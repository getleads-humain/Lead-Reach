// Diagnostic only. Do not mix induced failures with the corpus score.
// Point at a *completed replay*; neither condition can access live URLs.
import fs from 'node:fs';
import {args,readJson,run,writeJson} from '../lab/util.mjs';
import {root} from './chrome.mjs';

const {bin,out,host}=args();
if(!bin||!out||!host) throw Error('supply --bin PROBE --out EXISTING_RUN --host HOST');
const {key}=readJson(root+'/'+out+'/'+host+'/result.json');
const archive=readJson(root+'/refs/'+host+'-'+key+'/manifest.json');
const probe=`
;{
  let count=0;
  addEventListener('unhandledrejection', event=>{
    // Allow a real reporter to see the rejection, but cap the feedback loop.
    if(++count>=12) event.stopImmediatePropagation();
  },true);
  addEventListener('load',()=>{Promise.reject(new Error('reporter probe'));});
}`;
process.umask(0o077);
const tmp=fs.mkdtempSync(root+'/control-');
try {
  for(const hide of [false,true]) {
    const init=archive.init+(hide?';delete Document.prototype.referrer;':'')+probe;
    writeJson(tmp+'/manifest.json',{...archive,init});
    const p=await run('prlimit',['--as=4294967296','--',bin,root,tmp+'/manifest.json',tmp+'/shot.png','15000'],{timeout:20000});
    if(p.code!==0) throw Error(p.timedOut?'timeout':'failed: '+p.code);
    const result=JSON.parse(p.stdout);
    const notes=result.notes.filter(n=>n.startsWith('Unhandled promise rejection:'));
    // Keep details inside the cache, not on the terminal.
    const variant=hide?'referrer-hidden':'normal';
    writeJson(root+'/'+out+'/'+host+'/'+variant+'.json',{notes,errors:result.errors,failure:result.failure});
    console.log({variant,timeout:result.timeout,errors:result.errors.length,
      rejectionCounts:notes.map(n=>Number(n.match(/\(×(\d+)\)$/)?.[1]||1))});
  }
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
