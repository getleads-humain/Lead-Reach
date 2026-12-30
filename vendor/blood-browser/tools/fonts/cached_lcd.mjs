// Historical control only: never launch Chrome or create new LCD references.
// Requires the format 5 cache produced on this revision of the lab image.
import {at, pool, sha} from '../../tests/lab/util.mjs';
import {Scorer} from '../../tests/lab/scorer.mjs';
import {Service, invoke} from '../../tests/lab/engine.mjs';
import {MAX_FULL} from '../../tests/lab/chrome.mjs';
import {corpus} from '../../tests/corpus/corpus.mjs';
import {serve} from '../../tests/lab/server.mjs';
import fs from 'node:fs';

const pages = corpus({category:'site,text,i18n'});
function cached(p) {
  const key = sha([5,p.id,p.hash,p.width,p.height,p.shot,p.wait||'',p.dark?'dark':'',
    '151.0.7922.108','1d1dab0a59c4'].join('\n')).slice(0,24);
  return at('refs',key,'ref.png');
}
if (pages.length!==625 || pages.some(p=>!fs.existsSync(cached(p)))) throw Error('Need complete old reference set');
const service = await Service.start(process.argv[2],12);
const server = await serve();
const scorer = new Scorer(6);
const lcd = {post:(path,body)=>service.post(path,{...body,text_aa:'lcd'})};
try {
  const start = Date.now(), result = {};
  await pool(pages,6,async p=>{
    const group = p.category.startsWith('site-')?'site':p.category;
    const r = result[group] ??= {total:0,passes:0,sizes:0,errors:0};
    r.total++;
    try {
      const {png} = await invoke({service:lcd,'visual-only':true},p,server.url(p));
      const ref = cached(p);
      const {scroll} = JSON.parse(fs.readFileSync(ref.replace(/png$/,'json')));
      const crop = p.shot==='full' && scroll[1]>MAX_FULL ? MAX_FULL : 0;
      const v = await scorer.visual(fs.readFileSync(ref),png,{crop});
      if (v.size) r.sizes++;
      if (v.visual>=.99) r.passes++;
    } catch { r.errors++; }
  });
  console.log(JSON.stringify({ms:Date.now()-start,result}));
} finally { service.stop(); await scorer.close(); await server.close(); }
