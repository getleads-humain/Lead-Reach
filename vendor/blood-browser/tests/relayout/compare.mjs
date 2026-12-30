// Compare multi-output CLI jobs from two feature-matched builds. Public lab
// fixtures only. Same origin (including port), seed, viewport and wait.
import { corpus } from '../corpus/corpus.mjs';
import { args, pool, run, sha, shard } from '../lab/util.mjs';
import { serve } from '../lab/server.mjs';

const o = args();
const pages = shard(corpus({category:'gen,apps', ...o}), o.shard);
const s = await serve();
import { script } from './sample.mjs';
async function render(bin,p) {
  const argv = ['render','--wait-until','load','--clock-ms','1672531200000','--seed','repeat','--viewport',p.width+'x'+p.height,
    '--outputs','markdown,text,data,screenshot','--script',script];
  if (p.wait) argv.push('--wait-function',p.wait);
  if (p.dark) argv.push('--dark');
  const r = await run(bin,[...argv,s.url(p)],{cap:64<<20});
  if (r.code !== 0) return null;
  try {
    const {markdown,text,data,screenshot} = JSON.parse(r.stdout);
    if (!Array.isArray(data) || !screenshot?.base64 || markdown == null || text == null) return null;
    return [markdown,text,...data,screenshot.base64].map(x => sha(JSON.stringify(x)));
  } catch { return null; }
}
let passed=0, failed=0;
try {
  await pool(pages, +(o.jobs || 4), async p => {
    const a=await render(o.before,p), b=await render(o.after,p);
    if (!a || !b) {
      failed++;
      console.error(p.id,'job error',!a,!b);
    } else if (a.every((x,i)=>x===b[i])) passed++;
    else console.error(p.id,'diff',['markdown','text','links','geometry/style','png'].filter((_,i)=>a[i]!==b[i]));
  });
} finally { await s.close(); }
console.log({passed, failed, total:pages.length});
if (passed !== pages.length || !passed) process.exitCode = 1;
