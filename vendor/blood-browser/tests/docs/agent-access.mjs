// Access rules are enforced by the browser. Confirm both the error and
// absence of a request to an otherwise reachable second origin.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {parseArgs} from 'node:util';
import {REPO,run} from '../lab/util.mjs';
import {shop} from './shop.mjs';

const {values:{bin}}=parseArgs({options:{bin:{type:'string'}}});
assert(bin);
const source=fs.readFileSync(path.join(REPO,'apps/web/content/docs/agent-access.mdx'),'utf8');
const commands=[...source.matchAll(/^```sh\n([\s\S]*?)^```$/gm)].map(m=>m[1]);
assert.equal(commands.length,2);
assert.equal(source.split('```').length,5);
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'docs-origin-'));
fs.symlinkSync(path.resolve(bin),path.join(cwd,'blood-browser'));
const site=await shop(), other=await shop();
const execute=code=>run('env',['-i','HOME='+cwd,'PATH='+cwd+':'+process.env.PATH,
  'SHOP_URL='+site.url,'OTHER_URL='+other.url,'/bin/sh','-ec',code],{cwd,timeout:14000});
try {
  for(const [i,expected] of [{products:['Mint','Rose','Earl Grey']},{result:'Welcome'}].entries()) {
    const result=await execute(commands[i]);
    assert.equal(result.code,0,result.stderr);
    assert(!result.stderr.includes('Error:'),result.stderr);
    const lines=result.stdout.toString().trim().split('\n');
    assert.deepEqual(JSON.parse(lines.at(-1)),expected);
  }
  assert(site.hits.includes('/items') && site.hits.includes('/start'));
  const base='blood-browser agent --no-llm --allow-private-networks --allow-origin "$SHOP_URL"';
  const refused=await execute(base+' --task "/goto $OTHER_URL/"');
  assert(refused.code>0);
  assert.match(refused.stderr,/allow-origin/);
  assert.deepEqual(other.hits,[]);
  const disabled=await execute(base+' --tools goto,wait,extract --url "$SHOP_URL/product/mint" --task "/click #add"');
  assert(disabled.code>0);
  assert.match(disabled.stderr,/not exposed|disabled/i);
  console.log('2/2 origin guide blocks, denied origin and tool checked');
} finally {
  site.close(); other.close();
  fs.rmSync(cwd,{recursive:true,force:true});
}
