import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { invoke, probe, extractText } from './engine.mjs';
import { encode } from './png.mjs';

test('adapter reads CLI envelopes and distinguishes timeout, crash and usage failures',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bb-adapter-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const bin=path.join(dir,'stub'), p={width:10,height:20};
  const png=encode({w:1,h:1,data:Buffer.alloc(4)});
  const message=JSON.stringify({base64:png.toString('base64'),notes:['Uncaught TypeError: x','image failed']});
  fs.writeFileSync(bin,`#!/bin/bash
case "$1" in
  text) echo '{"title":"t","content":"x"}' ;;
  screenshot) [[ "$*" == *--json* ]] || exit 2; echo '${message}' ;;
  eval) [[ "$*" == *--script* ]] || exit 2; echo '{"data":"{\\"ok\\":true}","notes":["n"]}' ;;
  *) exit 2 ;;
esac
`,{mode:0o700});
  const result=await invoke({bin},p,'http://localhost/');
  assert.deepEqual(result.png,png);
  assert.deepEqual(result.errors,['Uncaught TypeError: x']);
  assert.deepEqual(await invoke({bin},p,'http://localhost/',probe),{value:{ok:true},notes:['n']});
  assert.deepEqual(await invoke({bin},p,'http://localhost/',extractText),{title:'t',text:'x'});
  // A successful eval command can still have loaded an HTTP error page.
  const answer={status:404,data:'{"title":"missing"}'};
  fs.writeFileSync(bin,`#!/bin/sh
echo '${JSON.stringify(answer)}'
`);
  const service={post:async()=>({status:200,answer,ms:12})};
  for(const adapter of [{bin},{service}]){
    await assert.rejects(invoke(adapter,p,'http://localhost/missing',probe),
      {kind:'error',message:'document HTTP 404'});
  }
  answer.status=200;
  assert.deepEqual((await invoke({service},p,'http://localhost/',probe)).value,{title:'missing'});
  for(const [code,kind] of [[5,'timeout'],[101,'crash'],[2,'error']]) {
    fs.writeFileSync(bin,'#!/bin/sh\nexit '+code+'\n');
    await assert.rejects(invoke({bin},p,'http://localhost/'),{kind});
  }
});

test('missing binary is a configuration error, not a suite of failing cases',async()=>{
  const {checkBinary}=await import('./engine.mjs');
  assert.throws(()=>checkBinary({bin:'/no-such-directory/browser'}),/Missing executable/);
  const a={bin:'sh'};
  checkBinary(a);
  assert.ok(path.isAbsolute(a.bin));
});
