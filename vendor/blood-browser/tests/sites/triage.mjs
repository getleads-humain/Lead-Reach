// Aggregate per-page evidence, not exception counts. Multiple causes may
// occur on one page. No page text or stack is included in this summary.
import {readJson,quantile} from '../lab/util.mjs';
import {root} from './chrome.mjs';
import {extra,summary} from './compare.mjs';

for (const name of process.argv.slice(2)) {
  const dir=root+'/'+name;
  const rows=readJson(dir+'/results.json');
  const hits=new Map();
  const flag=(kind,id)=>{
    if(!hits.has(kind)) hits.set(kind,new Set());
    hits.get(kind).add(id);
  };
  for(const row of rows) {
    const {id,key}=row;
    if(row.soft) flag('settle cutoff',id);
    if(row.chromeTimeout) flag('Chrome timeout',id);
    if(row.timeout) flag(row.failure?.includes('quiet')?'idle timeout':'load or process timeout',id);
    if(!row.failure&&!row.soft&&!row.chromeTimeout&&row.equal&&row.visual<.99) flag('visual miss despite equal text',id);
    if(row.ref>=100&&row.got<.1*row.ref) flag('shell',id);
    if(!row.extra) continue;
    const ref=readJson(root+'/refs/'+id+'-'+key+'/ref.json');
    const got=readJson(dir+'/'+id+'/got.json');
    if(!ref.errors.length) flag('extra on exception-free Chrome page',id);
    for(const e of extra(ref.errors,got.errors)){
      // Only emit a bounded error class or API name, never query values.
      const api=e.match(/^ReferenceError: ([a-zA-Z_$][a-zA-Z0-9_$]{0,40}) is not defined/);
      const group=api?'missing '+api[1]:e.startsWith('TypeError: Not a function')?'not callable':
        e.startsWith('TypeError: Value is not iterable')?'not iterable':
        e.startsWith('<unprintable')?'unprintable':e.match(/^\w{0,30}Error\b/)?.[0]||'other';
      flag(group,id);
    }
  }
  console.log(name,summary(rows));
  for(const key of ['ms','rss','chromeMs','chromeRss']) {
    console.log(key,'p95',quantile(rows.map(r=>r[key]).filter(Number.isFinite),.95));
  }
  for(const [kind,set] of [...hits].sort((a,b)=>b[1].size-a[1].size)) {
    console.log(set.size,kind,[...set].slice(0,kind==='shell'?Infinity:3).join(', '));
  }
}
