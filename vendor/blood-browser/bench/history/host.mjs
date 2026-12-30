// Independent preflight only. An idle hypervisor reading doesn't establish
// that the guest will retain CPU while its vCPUs are runnable.
import os from 'node:os';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {idle,ticks,utilization} from '../meter.mjs';
import {sleep} from '../../tests/lab/util.mjs';

export const acceptable=({busy,steal})=>Number.isFinite(busy)&&busy>=.95&&busy<=1&&
  Number.isFinite(steal)&&steal>=0&&steal<=.01;

async function pressure(n){
  const barrier=new Int32Array(new SharedArrayBuffer(4));
  const workers=[];
  try {
    const ready=Array.from({length:n},()=>{
      const worker=new Worker(new URL(import.meta.url),
        {workerData:barrier.buffer});
      workers.push(worker);
      return once(worker,'message');
    });
    await Promise.all(ready);
    Atomics.store(barrier,0,1);
    Atomics.notify(barrier,0);
    const samples=[];
    for(let i=0;i<2;i++){
      const before=ticks();
      await sleep(10000);
      samples.push(utilization(before));
    }
    return samples;
  } finally {await Promise.all(workers.map(w=>w.terminate()));}
}
if(!isMainThread&&workerData instanceof SharedArrayBuffer){
  const barrier=new Int32Array(workerData);
  parentPort.postMessage(true);
  Atomics.wait(barrier,0,0);
  // Upper bound even if the coordinator goes away.
  const until=performance.now()+30000;
  while(performance.now()<until) {}
}else if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const n=os.availableParallelism();
  if(n!==8||os.cpus().length!==n)throw Error('wrong guest size or CPU affinity');
  const before=await idle(n);
  const samples=await pressure(n);
  console.log(JSON.stringify({date:new Date().toISOString(),n,before,samples}));
  if(!samples.every(acceptable))process.exitCode=2;
}
