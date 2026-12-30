import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright-core';
const foreign=http.createServer((req,res)=>res.end('<!doctype html><form autocomplete=off><input id=off><input id=card><input id=changed value=other><input id=i value=foreign>'));
await new Promise(r=>foreign.listen(0,'127.0.0.1',r));
const foreignBase=`http://127.0.0.1:${foreign.address().port}`;
const redirectOnReturn=process.argv.includes('--redirect-on-return');
let oneVisits=0;
const server=http.createServer((req,res)=>{
  const path=new URL(req.url,'http://x').pathname;
  if(path==='/one' && ++oneVisits===2 && redirectOnReturn) { res.writeHead(302,{location:foreignBase+'/one'}); return res.end() }
  res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});
  if(path==='/two') return res.end('<!doctype html><p>other</p>');
  const returned=oneVisits===2;
  res.end(`<!doctype html><form autocomplete=off><input id=off></form>${returned ? '<input id=card>' : '<input id=card autocomplete=cc-exp>'}<input id=first><input id=i><textarea id=t></textarea><input type=checkbox id=c><input id=p type=password><input id=h type=hidden value=initial><input id=f type=file>${returned ? '<input id=otp><input id=cc>' : '<input id=otp autocomplete=one-time-code><input id=cc autocomplete=cc-number>'}<a href=/two>next</a>`);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({executablePath:process.argv[2]});
try { const page=await browser.newPage(); page.setDefaultTimeout(6000);
 await page.goto(base+'/one'); await page.fill('#first','discarded'); await page.fill('#i','kept'); await page.fill('#t','kept'); await page.check('#c');
 await page.evaluate(()=>{off.value='private';p.value='secret';h.value='changed';otp.value='code';cc.value='card';card.value='expiry';document.querySelector('#first').id='changed';otp.setAttribute('autocomplete','section-a billing \t one-time-code webauthn');cc.setAttribute('autocomplete','section-b shipping \n cc-exp webauthn')}); await page.click('a'); await page.waitForURL('**/two'); await page.goBack();
 if (redirectOnReturn) {
   await page.waitForURL(foreignBase+'/one'); assert.equal(await page.locator('#card').inputValue(),''); assert.equal(await page.locator('#changed').inputValue(),'other'); assert.equal(await page.locator('#i').inputValue(),'foreign');
   console.log('issue-170 redirect-on-return no-leak: passed');
 } else {
   await page.waitForURL(base+'/one');
   assert.deepEqual(await page.evaluate(()=>[card.value,first.value,i.value,t.value,c.checked,off.value,p.value,h.value,f.value,otp.value,cc.value]),['','','kept','kept',true,'','','initial','','','']);
   console.log('issue-170 cross-document form restore: passed');
 }
} finally { await browser.close(); server.closeAllConnections(); server.close(); foreign.closeAllConnections(); foreign.close(); }
