// Compare selection independently of metrics. Each span contains one scalar.
import { launch } from "./cdp.mjs";
import { execFileSync } from "node:child_process";
import { mkdtempSync,writeFileSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cases = [];
for (const family of ["Arial","Helvetica","Times New Roman","Courier New","Lato","monospace","system-ui","serif","sans-serif","Verdana"]) {
  for (const scalar of "AáπЯאبकก中あ한∞√⚙★→♥😀🦊€ℝ𝔸☃") cases.push([family,16,400,"normal",100,scalar]);
}
const dir = mkdtempSync(join(tmpdir(),"faces-"));
const file = join(dir,"cases");
const c = await launch(["--force-device-scale-factor=1"]);
try {
  await c.evaluate(`(() => {
    ${JSON.stringify(cases)}.forEach(([family,size,w,s,x,text],i)=>{
      const a=document.createElement('span');
      a.id='s'+i;
      a.style.fontFamily=family;
      a.style.display='${process.env.INLINE ? "inline" : "inline-block"}';
      a.textContent=text;
      document.body.append(a);
    });
  })()`);
  writeFileSync(file, cases.map(row=>row.join("\t")).join("\n"));
  const lines = execFileSync(process.argv[2] || "/tmp/fontcheck",["faces",file],
    {encoding:"utf8",timeout:60000}).trim().split("\n");
  if (lines.length !== cases.length) throw Error(lines.length);
  let exact=0, missing=0, coveredMatches=0;
  for (const [i,row] of cases.entries()) {
    const [name,has] = lines[i].split("\t");
    const actual = (await c.fontsOf("#s"+i))[0]?.postScriptName;
    if (has==="false") missing++;
    if (actual===name) { exact++; if (has==="true") coveredMatches++; }
    else if (process.env.VERBOSE) console.error(row[0], row[5], "Chrome", actual, "Blood", name, has);
  }
  console.log({n:cases.length,exact,missing,coveredMatches});
} finally {
  await c.close();
  rmSync(dir,{recursive:true,force:true});
}
