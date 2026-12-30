import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { sha } from '../lab/util.mjs';

test('--reuse hashes an unchanged candidate once across sites and detects rebuilds', {skip:process.platform !== 'linux'}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-sites-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const page = path.join(dir, 'sites/pages/sample');
  fs.mkdirSync(page, {recursive:true});
  fs.writeFileSync(path.join(page, 'index.json'), JSON.stringify({document:true, url:'https://example.org/', resources:[]}));
  fs.cpSync(page, path.join(dir, 'sites/pages/another'), {recursive:true});
  const bin = path.join(dir, 'candidate');
  const result = path.join(dir, 'sites/trial/sample/result.json');
  const cli = fileURLToPath(new URL('./compare.mjs', import.meta.url));
  // A failed reference is enough to exercise the cache without launching Chrome.
  const stub = path.join(dir, 'stub.mjs');
  fs.writeFileSync(stub, `import { Browser } from '${new URL('../lab/cdp.mjs', import.meta.url)}';
    Browser.launch = async () => ({close: async () => {}, page: async () => {throw Error('fixture');}});
    import fs from 'node:fs';
    const read = fs.readFileSync;
    let reads = 0;
    fs.readFileSync = (file, ...args) => {
      if (file === ${JSON.stringify(bin)}) reads++;
      return read(file, ...args);
    };
    process.on('exit', () => fs.writeFileSync(process.env.BB_LAB + '/reads', String(reads)));
  `);
  const run = () => {
    execFileSync(process.execPath, ['--import', stub, cli, '--bin', bin, '--out', 'trial', '--reuse'], {
      env:{...process.env, BB_LAB:dir, CHROME:'/bin/true'}, stdio:'pipe', timeout:15000,
    });
    return JSON.parse(fs.readFileSync(result));
  };
  fs.writeFileSync(bin, '#!/bin/sh\nexit 1\n', {mode:0o700});
  const original = run();
  fs.writeFileSync(result, JSON.stringify({...original, marker:true}));
  assert.equal(run().marker, true);
  assert.equal(fs.readFileSync(path.join(dir, 'reads'), 'utf8'), '1');
  fs.writeFileSync(bin, '#!/bin/sh\nexit 2\n');
  const rebuilt = run();
  assert.equal(rebuilt.marker, undefined);
  assert.equal(rebuilt.key, original.key);
  assert.notEqual(rebuilt.binary, original.binary);
});

test('unreadable first executable and a changed build cannot leave reusable results', {skip:process.platform !== 'linux'}, t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bb-recheck-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const cli=fileURLToPath(new URL('./compare.mjs',import.meta.url));
  const stub=path.join(dir,'stub.mjs');
  fs.writeFileSync(stub,`import { Browser } from '${new URL('../lab/cdp.mjs', import.meta.url)}';
    Browser.launch=async()=>({close:async()=>{},page:async()=>{throw Error('fixture')}});
  `);
  const page=path.join(dir,'sites/pages/sample');
  fs.mkdirSync(page,{recursive:true});
  fs.writeFileSync(path.join(page,'index.json'),JSON.stringify({document:true,url:'https://example.org/',resources:[]}));
  const first=path.join(dir,'one'),second=path.join(dir,'two');
  fs.mkdirSync(first);fs.mkdirSync(second);
  const bin=path.join(first,'fixture');
  const run=()=>{
    execFileSync(process.execPath,['--import',stub,cli,'--bin','fixture','--out','trial','--reuse'],{
      env:{...process.env,PATH:first+':'+second+':'+process.env.PATH,BB_LAB:dir,CHROME:'/bin/true'},timeout:15000,stdio:'pipe'});
    return JSON.parse(fs.readFileSync(path.join(dir,'sites/trial/sample/result.json')));
  };
  fs.writeFileSync(bin,'#!/bin/sh\nexit 1\n',{mode:0o111});
  fs.writeFileSync(path.join(second,'fixture'),'#!/bin/sh\nexit 2\n',{mode:0o755});
  // Root and processes with CAP_DAC_READ_SEARCH can still read mode 0111.
  let expected=null;
  try { expected=sha(fs.readFileSync(bin)); }
  catch(e) { if(e.code!=='EACCES') throw e; }
  assert.equal(run().binary,expected);
  fs.chmodSync(bin,0o700);
  fs.writeFileSync(bin,'#!/bin/sh\nprintf "#!/bin/sh\\nexit 3\\n" > "$0.new"\nchmod 700 "$0.new"\nmv "$0.new" "$0"\nexit 1\n');
  const changed=run();
  assert.match(changed.failure,/exit 1/);
  assert.match(fs.readFileSync(bin,'utf8'),/exit 3/);
  assert.equal(changed.binary,null);
  assert.match(run().failure,/exit 3/);
});
