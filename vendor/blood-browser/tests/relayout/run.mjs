import { corpus } from '../corpus/corpus.mjs';
import { args, pool, run, shard } from '../lab/util.mjs';
import { serve } from '../lab/server.mjs';

const o = args(process.argv.slice(2), ['check','causes']);
const pages = shard(corpus({category:'gen,apps', ...o}), o.shard);
const s = await serve();
const stats = {};
let passed = 0;
try {
  await pool(pages, +(o.jobs || 4), async p => {
    const r = await run(o.bin, [s.url(p), String(p.width), String(p.height), p.wait || '',
      o.check ? 'check' : 'load', p.dark ? 'dark' : 'light']);
    if (r.code !== 0) {
      console.error(p.id, r.code, r.signal, r.stderr.slice(0,200));
      return;
    }
    const rows = JSON.parse(r.stdout);
    if (!rows.length) throw Error('missing trace');
    passed++;
    const suite = p.id.split('/')[0];
    for (const row of rows) {
      const key = suite + '/' + (o.causes ? row.cause : row.reason) + (row.first ? '/first' : '/again');
      const st = stats[key] ||= {passes:0, boxes:0, changed:0, identical:0, ns:0};
      st.passes++; st.boxes += row.boxes; st.changed += row.changed; st.ns += row.ns;
      if (!row.changed) st.identical++;
    }
  });
} finally { await s.close(); }
console.table(stats);
console.log({passed, total:pages.length});
if (passed !== pages.length || !passed) process.exitCode = 1;
