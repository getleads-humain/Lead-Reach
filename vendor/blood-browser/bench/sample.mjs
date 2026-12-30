// One independent thread: a walk of Chrome's smaps mustn't block CDP or HTTP.
// cgroup.procs also finds detached grandchildren. Ignore processes that exit
// during the walk; a permissions error, on the other hand, invalidates the run.
import fs from 'node:fs';
import {parentPort, workerData} from 'node:worker_threads';

const stop = new Int32Array(workerData);
parentPort.on('message', dir => {
  let samples=0, pss=0, rss=0, maxProcs=0, raced=0;
  parentPort.postMessage('ready');
  do {
    const start=performance.now();
    const pids=new Set(fs.readFileSync(dir+'/cgroup.procs','utf8').trim().split(/\s+/).filter(Boolean));
    let p=0, r=0, n=0;
    for (const pid of pids) {
      try {
        const s=fs.readFileSync('/proc/'+pid+'/smaps_rollup','utf8');
        p+=Number(/^Pss:\s+(\d+)/m.exec(s)[1]);
        r+=Number(/^Rss:\s+(\d+)/m.exec(s)[1]);
        n++;
      } catch (e) {
        if (!['ENOENT','ESRCH'].includes(e.code)) throw e;
        raced++;
      }
    }
    if (n) {
      samples++;
      maxProcs=Math.max(maxProcs,n);
      pss=Math.max(pss,p);
      rss=Math.max(rss,r);
    }
    // A cold CLI can complete between two 5 ms samples. Poll for the
    // first member promptly, then sample a lone process every millisecond.
    // Keep multi-process trees on the 5 ms budget; a walk is expensive.
    const interval=!n ? .2 : n===1 ? 1 : 5;
    Atomics.wait(stop,0,0,Math.max(.15,interval-(performance.now()-start)));
  } while (!Atomics.load(stop,0));
  parentPort.postMessage({samples,maxProcs,raced,pssMiB:pss/1024,rssMiB:rss/1024});
});
