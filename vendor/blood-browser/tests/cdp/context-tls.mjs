// Browser-level override must reach existing and future targets and
// turning it off must not leave the old connection or session enabled.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {serve} from '../lab/server.mjs';
const site=await serve({tls:true});
const browser=await chromium.launch({executablePath:process.argv[2]});
try {
  const root=await browser.newBrowserCDPSession();
  const url='https://localhost:'+site.tls.untrusted+'/';
  const page=await browser.newPage();
  const set=ignore=>root.send('Security.setIgnoreCertificateErrors',{ignore});
  const refused=p=>assert.rejects(p.goto(url+'?check'),/net::ERR_CERT/);
  await refused(page);
  await set(true);
  await page.goto(url+'?first');
  const second=await browser.newPage();
  await second.goto(url+'?second');
  await set(false);
  await refused(second);
  await refused(page);
  console.log('browser TLS: present target, future context and revocation passed');
}finally{await browser.close();await site.close()}
