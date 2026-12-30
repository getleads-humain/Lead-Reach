import test from 'node:test';
import assert from 'node:assert/strict';
import {launch, visit} from './chrome.mjs';
import {eligible} from './record.mjs';

test('reject credentials, literals, ports and non-HTTPS', ()=>{
  for(const url of ['https://127.0.0.1/','https://[::1]/','http://example.org','https://me@example.org/','https://example.org:8080/'])
    assert.equal(eligible(url),false);
  assert(eligible('https://static.example.org/app.js'));
});

test('load a page and third-party script only from memory',async ()=>{
  const browser=await launch();
  try {
    const value=await visit(browser,'https://site.test/',key=>{
      const html=key==='https://site.test/';
      if(!html && key!=='https://cdn.test/app.js') return;
      return {headers:[{name:'content-type',value:html?'text/html':'text/javascript'}],status:200,
        data:Buffer.from(html?'<body><script src="https://cdn.test/app.js"></script>':
          'document.body.textContent=[location.origin, Date.now(), +new Date(), Math.random()].join(" ")')};
    },3000,p=>p.eval('document.body.textContent'));
    assert.equal(value,'https://site.test 1798070400000 1798070400000 0.2523451747838408');
  } finally {await browser.close();}
});

import {extra,summary} from './compare.mjs';
test('one known exception cannot excuse another of the same type',()=>{
  assert.deepEqual(extra(['TypeError: foo'],['TypeError: bar','TypeError: baz','ReferenceError: gone']),
    ['TypeError: baz','ReferenceError: gone']);
  const s=summary([{timeout:true,failure:'timed out',equal:true,dice:1,visual:1},
    {equal:false,dice:.96,visual:.97,extra:1,ref:1000,got:30}]);
  assert.equal(s.equal,0);
  assert.equal(s.visual,0);
  assert.equal(s.total,2);
  assert.equal(s.extra,1);
  assert.equal(s.shell,1);
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {init} from './chrome.mjs';
import {run,sha} from '../lab/util.mjs';

test('Blood probe runs third-party scripts with the same clock, blocks misses and reports errors',
  {skip:!process.env.SITE_BIN},async()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fixture-'));
    try {
      fs.mkdirSync(dir+'/bytes');
      const url='https://site.test/';
      function resource(url,kind,data){
        const body=sha(data);
        fs.writeFileSync(dir+'/bytes/'+body,data);
        return {url,status:200,body,headers:[{name:'content-type',value:'text/'+kind}]};
      }
      const resources=[
        resource(url,'html','<body><script src="https://cdn.test/app.js"></script><script src="/miss.js"></script>'),
        resource('https://cdn.test/app.js','javascript',
          'document.cookie="pref=on; Path=/";document.body.textContent=[location.origin, Date.now(), +new Date(), Math.random(), document.cookie].join(" ");throw new TypeError("caught");')
      ];
      fs.writeFileSync(dir+'/manifest',JSON.stringify({url,resources,init,fonts:[]}));
      const r=await run(process.env.SITE_BIN,[dir,dir+'/manifest',dir+'/shot.png'],{timeout:10000});
      assert.equal(r.code,0,r.stderr);
      const got=JSON.parse(r.stdout);
      assert.equal(got.text.trim(),'https://site.test 1798070400000 1798070400000 0.2523451747838408 pref=on');
      assert.match(got.errors[0],/TypeError/);
      assert(got.missing.some(s=>s.includes('miss.js')));
      assert(fs.statSync(dir+'/shot.png').size>1000);
    } finally {fs.rmSync(dir,{recursive:true});}
  });

test('cross-origin iframe transfer finishes and scripts in it use the same clock',async ()=>{
  const browser=await launch();
  try {
    const value=await visit(browser,'https://site.test/',key=>{
      const html=key==='https://site.test/';
      if(!html && key!=='https://frame.invalid/') return;
      return {headers:[{name:'content-type',value:'text/html'}],status:200,
        data:Buffer.from(html?'<script>onmessage=e=>document.title=e.data</script><iframe src="https://frame.invalid/"></iframe>':
          '<script>parent.postMessage(String(Date.now()),"*")</script>')};
    },4000,async (p,r)=>[r.loaded,r.settled,await p.eval('document.title')]);
    assert.deepEqual(value,[true,true,'1798070400000']);
  } finally {await browser.close();}
});

test('report uncaught errors from swapped subframes, not just the parent',async ()=>{
  const browser=await launch();
  try {
    const errors=await visit(browser,'https://site.test/',key=>{
      const html=key==='https://site.test/';
      if(!html && key!=='https://frame.invalid/')return;
      return {headers:[{name:'content-type',value:'text/html'}],status:200,
        data:Buffer.from(html?'<iframe src="https://frame.invalid/"></iframe>':
          '<script>throw new TypeError("frame failure")</script>')};
    },4000,(_p,r)=>r.errors);
    assert.equal(errors.filter(s=>s.includes('frame failure')).length,1);
  } finally {await browser.close();}
});

import {decode} from '../lab/png.mjs';
test('reference anti-aliasing keeps opaque black text on white neutral',async()=>{
  const browser=await launch();
  try {
    const url='https://site.test/';
    const png=await visit(browser,url,key=>key===url?{
      status:200,headers:[{name:'content-type',value:'text/html'}],
      data:Buffer.from('<!doctype html><body style="color:black;background:white;font:16px Arial">Directory and contacts')
    }:null,4000,async p=>Buffer.from((await p.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    const {data}=decode(png);
    let edges=0,fringe=0;
    for(let i=0;i<data.length;i+=4){
      if(data[i]!==data[i+1]||data[i]!==data[i+2])fringe++;
      if(data[i]>0&&data[i]<255)edges++;
    }
    assert.ok(edges>50);
    assert.equal(fringe,0);
  } finally {await browser.close();}
});

test('a soft script cutoff is not a pass or a hard wait timeout',()=>{
  const s=summary([{soft:true,equal:true,dice:1,visual:1}]);
  assert.equal(s.soft,1);
  assert.equal(s.equal,0);
  assert.equal(s.visual,0);
  assert.equal(s.timeout,0);
});
