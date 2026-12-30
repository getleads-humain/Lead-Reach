// Scripts disabled, no eval, no waits for application state. Compare actual
// stdout bytes, including absolute links, serialized HTML and PNG bytes.
import { generate } from '../corpus/generate.mjs';
import { args, pool, run } from '../lab/util.mjs';
import { serve } from '../lab/server.mjs';

const o = args();
const pages = generate().pages;
const s = await serve();
let failed = 0, matched = 0, changed = 0;
try {
  await pool(pages, Number(o.jobs || 4), async p => {
    const flags = ['--no-js','--clock-ms','1672531200000','--seed','repeat',
      '--wait-until','load','--viewport',p.width+'x'+p.height];
    if (p.dark) flags.push('--dark');
    for (const cmd of [['render','--outputs','markdown,text,html,screenshot'],['links']]) {
      const argv = [...cmd, ...flags, s.url(p)];
      const a = await run(o.before, argv, {cap:256<<20,timeout:60000});
      const b = await run(o.after, argv, {cap:256<<20,timeout:60000});
      if (a.code !== 0 || b.code !== 0 || !a.stdout.length || a.stdout.length >= 256<<20 || b.stdout.length >= 256<<20) {
        console.error('job error',p.id,cmd[0],a.code,b.code);
        failed++;
        return;
      }
      if (!a.stdout.equals(b.stdout)) {
        console.error('different',p.id,cmd[0]);
        changed++;
        return;
      }
    }
    matched++;
  });
} finally { await s.close(); }
console.log({matched,failed,changed,total:pages.length});
if (!matched || failed || changed) process.exitCode = 1;
