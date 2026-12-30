// Developer diagnostics only. Compare two Blood builds on the same input,
// never rank an incorrect rendering against a third-party browser.
import fs from 'node:fs';
import {sha,run} from '../tests/lab/util.mjs';
import {decode} from '../tests/lab/png.mjs';
import {spread} from './report.mjs';
import {ticks,utilization} from './meter.mjs';


export async function ab(meta,pages,out) {
  const alt='out/candidate', base='out/baseline';
  const t=ticks(), rows=[];
  const log=r=>fs.appendFileSync(out+'/ab.jsonl',JSON.stringify(r)+'\n');
  const {date,commit,versions,cpu,kernel,cores,start}=meta;
  log({date,harness:commit,versions,cpu,kernel,cores,start,pages,
    base:sha(fs.readFileSync(base)),candidate:sha(fs.readFileSync(alt)),diagnostic:true});
  for(const p of pages) {
    // Explicit --sync on the baseline isolates file publication overhead.
    const options=p.id==='small'?['base','candidate','sync']:['base','candidate'];
    let pixels;
    for(let i=-1;i<20;i++) {
      const shift=(i+1)%options.length;
      for(const variant of options.slice(shift).concat(options.slice(0,shift))) {
        const path=out+'/shot.json';
        const argv=['screenshot','--timings','--width',String(p.width),'--height',String(p.height),'-o',path,p.url];
        if(variant==='sync') argv.splice(1,0,'--sync');
        const exe=variant==='candidate'?alt:base;
        const r=await run(exe,argv);
        if(r.code!==0) throw Error(p.id+' '+r.stderr.slice(0,160));
        const {base64,timings,status}=JSON.parse(fs.readFileSync(path));
        fs.unlinkSync(path);
        const png=Buffer.from(base64,'base64');
        const {w,h,data}=decode(png);
        const hash=sha(data);
        pixels??=hash;
        if(w!==p.width || h!==p.height || status!==200 || pixels!==hash) throw Error('different output '+p.id);
        if(i>=0) {
          const row={id:p.id,variant,i,pixels,bytes:png.length,wall:r.ms,timings};
          rows.push(row);
          log(row);
        }
      }
    }
  }
  const end={end:new Date().toISOString(),...utilization(t)};
  log(end);
  const md=['# Provisional paired Blood diagnostics (not browser comparisons)','',
    'Steal: '+(end.steal*100).toFixed(1)+'%'+(end.steal>.01?' — contended; do not use for speed claims.':''),'',
    'Blood both builds: default wait. Median / p10 / p90 in ms. CLI wall includes --timings JSON to disk. 20 pairs; exact decoded RGBA required.',
    '', '| Page | Variant | Wall | Render | First byte | Encode | PNG bytes |','|---|---|---:|---:|---:|---:|---:|'];
  for(const [key,xs] of Object.entries(Object.groupBy(rows,r=>r.id+' | '+r.variant))) {
    const cols=['wall','total','first byte','encode'].map(k=>spread(xs.map(x=>k==='wall'?x.wall:x.timings[k]/1000)).map(x=>x.toFixed(2)).join(' / '));
    md.push('| '+key+' | '+cols.join(' | ')+' | '+xs[0].bytes+' |');
  }
  fs.writeFileSync(out+'/ab.md',md.join('\n')+'\n');
}
