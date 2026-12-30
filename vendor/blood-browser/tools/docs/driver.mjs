// The Classic server passes a verb/path pair from the front to a page.
// Element routes use a second switch over the suffix, after resolving the ID.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const sourceDir = new URL('../../pkg/app/',import.meta.url);
const words = s => [...s.matchAll(/"([\w.:]+)"/g)].map(m=>m[1]);
function group(s,re) {
  const match = s.match(re);
  assert(match,'Review WebDriver dispatch: '+re);
  return words(match[1]);
}

export function driver(app = sourceDir) {
  const files = fs.readdirSync(app).filter(f=>/^(webdriver|control|bidi)\w*\.blood$/.test(f)
    && !f.endsWith('_tests.blood'));
  const src = Object.fromEntries(files.map(f=>[f,fs.readFileSync(new URL(f,app),'utf8')]));
  const classic = new Map(), bidi = new Set(), refused = new Set();
  function route(verb,path) {
    const verbs = classic.get(path) ?? new Set();
    verbs.add(verb);
    classic.set(path,verbs);
  }
  for (const [file,source] of Object.entries(src)) {
    for (const line of source.split('\n')) {
      if (line.trimStart().startsWith('//') || file.endsWith('_validate.blood')) continue;
      const suffix = line.match(/_ if op\.starts_with\("(GET|POST|DELETE) (\w+)\/"\) && op\.ends_with\("\/(\w+)"\)/);
      if (suffix) route(suffix[1],suffix[2]+'/:'+suffix[2]+'/'+suffix[3]);
      // Only dispatch sites, not timeout lists, emitted events or example URLs.
      if (!/^\s*(?:"|\||(?:else )?if (?:op|route|verb) (?:==|is) )/.test(line)) continue;
      for (const [,verb,path] of line.matchAll(/"(GET|POST|DELETE) ([\w/]*)"/g)) {
        if (line.includes('f.cfg.standalone')) continue;
        if (path.endsWith('/')) {
          if (path==='cookie/') route(verb,path+':name');
          continue;
        }
        route(verb,path);
      }
      if (/^(bidi|control_page)/.test(file)) {
        for (const name of words(line.split('=>')[0].split('{')[0])) {
          // The driver.* frame is internal, not a BiDi module.
          if (name.startsWith('driver.') || !/^[a-z][\w:]*\.[a-z]\w*$/.test(name)) continue;
          bidi.add(name);
          if (/=>\s*fail wd_error\("unsupported operation"/.test(line)) refused.add(name);
        }
      }
    }
  }
  const el = src['control_elements.blood'];
  for (const [,verb,name] of el.match(/parts\.len\(\) == 1 && verb is ([^\n{]+)/)[1].matchAll(/"(POST) (\w+)"/g))
    route(verb,name);
  const prefix = 'element/:element/';
  for (const name of group(el,/op\.starts_with\("POST element\/"\) && parts\[2\] is ([^\n{]+)/)) route('POST',prefix+name);
  for (const name of group(el,/verb\.starts_with\("POST "\) && action is ([^\n{]+)/)) {
    route('POST',prefix+name);
    route('POST','shadow/:shadow/'+name);
  }
  for (const name of group(el,/verb == "GET element" && parts\[1\] == ("\w+")/)) route('GET','element/'+name);
  const blocks = el.split('match action {').slice(1);
  assert.equal(blocks.length,2,'review element switches');
  blocks.forEach((s,i)=>{
    for (const [,name] of s.split('_ => fail wd_error')[0].matchAll(/^\s*"(\w+)" =>/gm))
      route('GET',prefix+name+(i===0?'/:name':''));
  });
  assert(classic.get('/session')?.has('POST') && classic.get('')?.has('DELETE'));
  assert(classic.get('element')?.has('POST') && classic.get('element/:element/click')?.has('POST'));
  assert(classic.get('screenshot')?.has('GET') && bidi.has('session.new'));
  return {classic:Object.fromEntries([...classic.keys()].sort().map(key=>[key,[...classic.get(key)].sort()])),
    bidi:Object.fromEntries([...bidi].sort().map(name=>[name,refused.has(name)?'Refused':'Handler']))};
}

if (process.argv[1]===fileURLToPath(import.meta.url)) console.log(JSON.stringify(driver(),null,2));
