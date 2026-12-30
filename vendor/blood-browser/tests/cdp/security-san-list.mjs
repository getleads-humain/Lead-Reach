import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import http2 from 'node:http2';
import {chromium} from 'playwright-core';
import {serve} from '../lab/server.mjs';

const listen=(s)=>new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',()=>resolve(s.address().port));});
const close=s=>new Promise(resolve=>s.close(resolve));
const certDir=fs.mkdtempSync(path.join(os.tmpdir(),'blood-san-'));
const openssl=(...args)=>execFileSync('openssl',args,{cwd:certDir,stdio:'pipe'});
try {
  openssl('req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:P-256','-nodes','-days','1','-keyout','key.pem','-out','cert.pem','-subj','/CN=without-san');
  const noSan=http2.createSecureServer({key:fs.readFileSync(path.join(certDir,'key.pem')),cert:fs.readFileSync(path.join(certDir,'cert.pem'))},(_req,res)=>res.end('ok'));
  const noSanPort=await listen(noSan);
  const site=await serve({tls:true});
  const browser=await chromium.launch({executablePath:process.argv[2],args:['--ignore-certificate-errors']});
  try {
    const page=await browser.newPage();
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    const detailsFor=async url=>{
      const received=new Promise(resolve=>cdp.on('Network.responseReceived',event=>{if(event.response.url===url)resolve(event.response.securityDetails);}));
      await page.goto(url); return received;
    };
    const good=`https://localhost:${site.tls.good}/`;
    const withSan=await detailsFor(good);
    const withoutSan=await detailsFor(`https://localhost:${noSanPort}/`);
    console.log(JSON.stringify({withSan:withSan.sanList,withoutSan:withoutSan.sanList}));
    assert.deepEqual(withSan.sanList,['localhost','*.localhost','127.0.0.1','::1']);
    assert.deepEqual(withoutSan.sanList,[]);
  } finally { await browser.close(); await site.close(); await close(noSan); }
} finally { fs.rmSync(certDir,{recursive:true,force:true}); }
