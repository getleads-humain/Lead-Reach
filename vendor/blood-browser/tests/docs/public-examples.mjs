// The public examples have two gates. Offline, substitute only the site
// and permission to reach loopback. The opt-in live check runs the same
// source unchanged. Neither path depends on a heading existing.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {REPO,run} from '../lab/util.mjs';

export const exampleURL='https://example.com';
export function checkParagraph(value) {
  assert.equal(typeof value,'string','the paragraph is missing');
  assert.match(value,/documentation examples/i,'unexpected paragraph');
}

export async function opening(slug,bin,{live=false}={}) {
  const page=fs.readFileSync(path.join(REPO,'apps/web/content/docs',slug+'.mdx'),'utf8');
  const code=page.split('```')[1];
  assert.match(code,/^sh\n[^\n]+\n$/,'expected one opening command');
  const line=code.slice(3);
  assert.equal(line.split(exampleURL).length,2);
  assert(!line.includes('--allow-private-networks'));
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'docs-opening-'));
  let local, count=0;
  try {
    fs.symlinkSync(path.resolve(bin),path.join(dir,'blood-browser'));
    let sample=line;
    if(!live) {
      local=createServer((req,res)=>{
        if(req.url==='/') count++;
        res.setHeader('content-type','text/html');
        res.end('<title>Example Domain</title><p>For documentation examples.</p><p><a href="/more">Learn more</a></p>');
      });
      local.listen(0,'127.0.0.1');
      await once(local,'listening');
      sample=line.replace(exampleURL,'http://127.0.0.1:'+local.address().port)
        .replace('blood-browser agent ','blood-browser agent --allow-private-networks ')
        .replace('blood-browser run read.js','blood-browser run read.js --allow-private-networks');
    }
    const result=await run('env',['-i','HOME='+dir,'PATH='+dir+':'+process.env.PATH,
      '/bin/sh','-ec',sample],{cwd:dir,timeout:live?35000:8000});
    assert.equal(result.code,0,result.stderr||result.signal);
    if(!live) assert.equal(count,1);
    const out=result.stdout.toString();
    if(slug==='agent') checkParagraph(JSON.parse(out).about);
    else {
      assert.equal(slug,'saved-scripts');
      checkParagraph(out);
      assert.match(out,/\[.+?\]\(https?:\/\//,'missing Markdown link');
    }
  } finally {
    local?.close();local?.closeAllConnections();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
