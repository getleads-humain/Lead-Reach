// Check standalone script word widths. Use a FONTDIR of symlinks to installed
// fonts when the lab faces live in several directories. No page downloads.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {launch} from './cdp.mjs';
import {at} from '../../tests/lab/util.mjs';

const scripts = {bn:'Bengali',hi:'Devanagari',ta:'Tamil',te:'Telugu',my:'Myanmar',
  km:'Khmer',th:'Thai',ar:'Arabic',he:'Hebrew'};
const rows = [];
for (const [lang,script] of Object.entries(scripts)) {
  const page = fs.readFileSync(at('corpus','gen','i18n',lang+'-article.html'),'utf8');
  const words = new Set(page.match(new RegExp('[\\p{Script='+script+'}]+','gu')));
  for (const word of words) rows.push(['Noto Sans '+script,32,400,'normal',100,word]);
}
const dir = mkdtempSync(join(tmpdir(),'script-measure-'));
const chrome = await launch();
try {
  const file = join(dir,'cases');
  fs.writeFileSync(file,rows.map(r=>r.join('\t')).join('\n'));
  const got = execFileSync(process.argv[2],['measure',file],{encoding:'utf8',timeout:30000}).trim().split('\n');
  const measure = rows => rows.map(([family,size,,,,word])=>{
    const span = document.createElement('span');
    span.style.cssText = 'display:inline-block;white-space:nowrap;font:'+size+'px "'+family+'"';
    span.textContent = word;
    document.body.appendChild(span);
    return span.getBoundingClientRect().width;
  });
  const expected = await chrome.evaluate('('+measure.toString()+')('+JSON.stringify(rows)+')');
  let pass = 0;
  for (let i=0;i<rows.length;i++) {
    const [width,,,,font] = got[i].split('\t');
    if (!font.startsWith(rows[i][0].replaceAll(' ',''))) throw Error('Missing face: '+rows[i][0]);
    if (Math.abs(+width-expected[i])<=1/64) pass++;
    else console.log(rows[i][0],rows[i][5],expected[i],width);
  }
  console.log(pass+'/'+rows.length+' widths within one layout unit');
} finally { await chrome.close(); rmSync(dir,{recursive:true,force:true}); }
