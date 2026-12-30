import fs from 'node:fs';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {Worker} from 'node:worker_threads';
import {sleep} from '../tests/lab/util.mjs';

const read = f=>fs.readFileSync(f,'utf8');
export const dir = name=>process.env.BB_CGROUP+'/'+name;
const cpu = name=>Number(/^usage_usec (\d+)/m.exec(read(dir(name)+'/cpu.stat'))[1]);

export function launch(name,cmd,capture=false) {
  // Before exec, never migrate after fork (would miss early children).
  return spawn('/bin/sh',['-ec','echo 0 >"$0/cgroup.procs"; exec "$@"',dir(name),...cmd],
    {stdio:['ignore',capture?'pipe':'ignore','pipe']});
}

export async function drain(name) {
  if (!read(dir(name)+'/cgroup.procs').trim()) return;
  fs.writeFileSync(dir(name)+'/cgroup.kill','1');
  for(let i=0;i<200;i++) {
    await sleep(5);
    if (!read(dir(name)+'/cgroup.procs').trim()) return;
  }
  throw Error('cannot empty cgroup '+name);
}

export class Meter {
  stop=new Int32Array(new SharedArrayBuffer(4));
  sampler=new Worker(new URL('./sample.mjs',import.meta.url),{workerData:this.stop.buffer});
  async measure(name,count,work) {
    const fd=fs.openSync(dir(name)+'/memory.peak','r+');
    try {
      Atomics.store(this.stop,0,0);
      this.sampler.postMessage(dir(name));
      await once(this.sampler,'message');
      try {
        // Linux >=6.12: the reset is per open file description.
        fs.writeSync(fd,'0');
        const before=cpu(name), start=performance.now();
        const value=await work();
        const ms=performance.now()-start;
        const cpuSec=(cpu(name)-before)/1e6;
        const b=Buffer.alloc(64);
        const peakMiB=Number(b.toString('ascii',0,fs.readSync(fd,b,0,64,0)))/1048576;
        return {value,stats:{ms,cpuSec,perPageCpuSec:cpuSec/count,peakMiB,...await this.finish()}};
      } finally {
        if (!Atomics.load(this.stop,0)) await this.finish();
      }
    } finally {fs.closeSync(fd);}
  }
  async finish() {
    const done=once(this.sampler,'message');
    Atomics.store(this.stop,0,1);
    Atomics.notify(this.stop,0);
    const [stats]=await done;
    if (!stats.samples) throw Error('missed entire tree');
    return stats;
  }
}

export function ticks() {
  const a=read('/proc/stat').split('\n')[0].trim().split(/\s+/).slice(1,9).map(Number);
  return [a.reduce((x,y)=>x+y),a[3],a[7]];
}
export async function idle(cores) {
  const a=ticks();
  await sleep(2500);
  const {busy,steal}=utilization(a);
  const load=read('/proc/loadavg').split(' ').slice(0,3).map(Number);
  const stats={load,busy,steal};
  if (load[0]>cores/2 || stats.busy>0.15 || stats.steal>.01)
    throw Error('busy machine; wait for idle: '+JSON.stringify(stats));
  return stats;
}

export function utilization(a) {
  const [all,free,lost]=ticks().map((n,i)=>n-a[i]);
  return {busy:1-free/all,steal:lost/all};
}
