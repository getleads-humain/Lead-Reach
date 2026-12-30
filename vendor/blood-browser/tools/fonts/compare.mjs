// blood build fontcheck.main -o /tmp/fontcheck && node tools/fonts/compare.mjs /tmp/fontcheck
import { launch } from "./cdp.mjs";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cases = [];
for (const family of ["Arial","Helvetica","sans-serif","Times New Roman","serif","Courier New",
  "monospace","system-ui","DejaVu Serif","Lato","Arial Narrow","Georgia","Verdana","Liberation Sans"])
for (const size of [9,10,11,12,13,13.5,14,15,16,17,18,20,24,32,48])
for (const [weight, style] of [[400,"normal"],[700,"normal"],[400,"italic"]])
for (const text of ["i","iiiiiiiiii","a","A","V","AV","To WA","office ffi", "fluff", "0123456789",
  "Hamburgefonstiv Hello, World 123","Café déjà vu","A  B $42.50","A\u0301","The quick brown fox."])
  cases.push([family,size,weight,style,100,text]);

const dir = mkdtempSync(join(tmpdir(),"measure-"));
const file = join(dir,"cases");
const c = await launch(["--force-device-scale-factor=1"]);
try {
  const ref = await c.evaluate(`(() => {
    document.body.style.whiteSpace = "nowrap"; // keep the baseline marker on the same line
    const spans = ${JSON.stringify(cases)}.map(([font,size,w,s,stretch,t])=>{
      const a = document.createElement('span');
      a.style.cssText = 'white-space:pre';
      a.style.fontFamily = font;
      a.style.fontSize = size+'px';
      a.style.fontWeight = w;
      a.style.fontStyle = s;
      a.textContent = t;
      const marker = document.createElement('i');
      marker.style.display = 'inline-block';
      document.body.append(a,marker,document.createElement('br'));
      return [a,marker];
    });
    return spans.map(([a,marker])=>{
      const r = a.getBoundingClientRect();
      return [r.width,r.height,marker.getBoundingClientRect().top-r.top];
    });
  })()`);
  writeFileSync(file, cases.map(row=>row.join("\t")).join("\n"));
  const lines = execFileSync(process.argv[2] || "/tmp/fontcheck",["measure",file],
    {encoding:"utf8",maxBuffer:8000000,timeout:60000}).trim().split("\n");
  if (lines.length !== cases.length) throw Error(lines.length);
  let exact=0, close=0, both=0, heights=0, baselines=0;
  const byFont = {};
  for (const [i,row] of cases.entries()) {
    const [w,a,d] = lines[i].split('\t').map(Math.fround);
    const [rw,rh,ra] = ref[i];
    const dw = Math.abs(rw-w);
    // Blink encloses the end of the inline run in its 1/64 px layout grid.
    const ok = Math.ceil(w*64)/64 === rw;
    exact += +ok;
    baselines += +(a === ra);
    heights += +(a+d === rh);
    both += +(ok && a+d === rh);
    close += +(dw <= 1/64);
    if (!ok || a+d !== rh || a !== ra) {
      const bad = byFont[row[0]] ??= [0,0,0];
      if (!ok) bad[0]++;
      if (a+d !== rh) bad[1]++;
      if (a !== ra) bad[2]++;
      if (process.env.VERBOSE) console.error(row.join(" "), lines[i], rw, rh, ra);
    }
    if (row[0]==="Arial" && row[1]===16 && row[2]===400 && row[3]==="normal" && i%15<6)
      console.log(row[5], "Chrome",rw,"Blood",w);
  }
  console.log({n:cases.length,exact,heights,baselines,both,withinOneLayoutUnit:close,failures:byFont});
} finally {
  await c.close();
  rmSync(dir,{recursive:true,force:true});
}
