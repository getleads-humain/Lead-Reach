import { probe } from '../interactive/probe.mjs';
import { args, pool, readJson, run } from '../lab/util.mjs';
import { pathToFileURL } from 'node:url';

const o = args();
const root = process.env.INTERACTIVE || 'out/interactive';
const pages = readJson(root+'/manifest.json');
let passed=0;
await pool(pages, Number(o.jobs || 4), async p => {
  // The same scripted activation sequence as tests/interactive/run.mjs.
  // Read every element before and after to force both geometry states.
  const script = `(() => {
    ${probe};
    for (const a of ${JSON.stringify(p.action)}) {
      const el = document.getElementById(a[0]);
      if (a.length===1) el.click();
      else {
        el.value = a[1];
        for (const k of ['input','change']) el.dispatchEvent(new Event(k,{bubbles:true}));
      }
    }
    return ${probe};
  })()`;
  const url = pathToFileURL(root+'/pages/'+p.id+'.html').href;
  if (o.before && o.after) {
    for (const phase of ['before','after']) {
      const flags = ['render','--wait-until','load','--seed','repeat','--clock-ms','1672531200000',
        '--viewport',p.width+'x'+p.height,'--outputs','markdown,text,screenshot,data','--script',probe];
      if (phase === 'after') flags.push('--actions', JSON.stringify([{evaluate:script}]));
      const a = await run(o.before, [...flags,url]);
      const b = await run(o.after, [...flags,url]);
      if (a.code || b.code || !a.stdout.equals(b.stdout) || !JSON.parse(a.stdout).screenshot?.base64) {
        console.error(p.id,phase,a.code,b.code);
        return;
      }
    }
    passed++;
    return;
  }
  const r = await run(o.bin, [url,
    String(p.width),String(p.height),script,'interactive','light']);
  if (r.code === 0 && JSON.parse(r.stdout).length) passed++;
  else console.error(p.id,r.code,r.stderr.slice(0,200));
});
console.log({passed,total:pages.length});
if (!passed || passed !== pages.length) process.exitCode = 1;
