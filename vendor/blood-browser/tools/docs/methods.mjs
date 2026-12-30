// The server's method tables are Blood match arms, not /json/protocol
// (which currently advertises no domains). Produce JSON as well as MDX.
// Read dispatch only: emitted events and names inside error strings aren't methods.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const sourceDir = new URL('../../pkg/app/',import.meta.url);
export function cdp(app = sourceDir) {
  const methods = new Map();
  const names = /"([A-Z]\w*\.[a-z]\w*)"/g;
  const add = (name,status) => {
    // A front-end action can accompany an empty reply (e.g. Browser.close).
    if (!methods.has(name) || status === 'Handler') methods.set(name,status);
  };
  for (const file of fs.readdirSync(app).sort()) {
    if (!/^(cdp|control)_.*\.blood$/.test(file) || file.endsWith('_tests.blood')) continue;
    // The trace recorder also switches on method names, but consumes events.
    // Only inspect command handlers and the front's special pre/post dispatch.
    const source = fs.readFileSync(new URL(file,app),'utf8')
      .split(/^(?=(?:priv|pub) fn )/m)
      .filter(fn=>/^priv fn client_message\(/.test(fn)
        || /\bmethod:\s*str\b[^)]*\)[^{]*(?:needs \{[^}]*\}\s*)?fails \{ CdpError \}/.test(fn))
      .join('\n');
    // Includes alternatives split over several lines.
    const arms = /^\s*("[A-Z]\w*\.[a-z]\w*"(?:\s*\|\s*"[A-Z]\w*\.[a-z]\w*")*)\s*(?:if [^\n]*?)?=>\s*(.*)$/gm;
    for (const [,pattern,body] of source.matchAll(arms)) {
      let status = 'Handler';
      if (body.startsWith('{ assert false')) status = 'Crashes page';
      else if (body.startsWith('fail ')) status = 'Refused';
      else if (/^(\{\}|(?:return )?(?:\.Some\()?"\{)/.test(body) && !body.includes('$')) status = 'Fixed reply';
      if (body.includes('print_pdf(') && source.includes('fail cdp_fail("PrintToPDF is not implemented")')) status = 'Refused';
      for (const [,name] of pattern.matchAll(names)) {
        // This arm tests the method again; only the chooser branch does work.
        if (pattern.includes('"Page.setInterceptFileChooserDialog"') && name !== 'Page.setInterceptFileChooserDialog'
            && source.includes('if method == "Page.setInterceptFileChooserDialog"')) add(name,'Fixed reply');
        else add(name,status);
      }
    }
    // A few switches dispatch before the main match. Ignore comparisons
    // inside a handler, such as a test for one of several DOM query modes.
    for (const [,name] of source.matchAll(/\bif method != "(\w+\.\w+)" \{ fail unknown\(method\)/g)) add(name,'Handler');
    for (const [,test,body] of source.matchAll(/^\s*\}?\s*(?:else )?if (method (?:is|==) [^{\n]+)\{(.*)$/gm)) {
      for (const [,name] of test.matchAll(names)) {
        if (!methods.has(name) || name === 'Runtime.runIfWaitingForDebugger' || test.startsWith('method is '))
          add(name,body.includes('return .Some("{}")') ? 'Fixed reply' : 'Handler');
      }
    }
  }
  assert(!methods.has('Network.loadingFinished') && !methods.has('Runtime.consoleAPICalled'),
    'CDP trace events are not commands');
  assert.equal(methods.get('DOMStorage.clear'),'Handler');
  assert.equal(methods.get('Storage.getUsageAndQuota'),'Handler');
  assert.equal(methods.get('Page.navigate'),'Handler');
  assert.equal(methods.get('Browser.close'),'Handler');
  assert(methods.has('Accessibility.getRootAXNode') && methods.has('Fetch.enable'));
  return Object.fromEntries([...methods].sort(([a],[b])=>a<b?-1:1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(cdp(),null,2));
