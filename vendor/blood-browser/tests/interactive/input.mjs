// Run each page once. Only CDP Input.* changes the document. Record the
// Chrome coordinates and key packets and replay them verbatim in Blood.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {once} from 'node:events';

const [exe,label,pattern='.*']=process.argv.slice(2);
const ref=exe==='chrome';
if(!exe||!ref&&(!label||label==='chrome'||!/^[A-Za-z0-9_-]+$/.test(label)))
  throw Error('input.mjs chrome | input.mjs BIN LABEL [filter: .*, literal, ^prefix, suffix$, a|b]');
if(!ref)process.env.CHROME=path.resolve(exe);
const {Browser,withTimeout}=await import('../lab/cdp.mjs');
const {filterRegex,jsLiteral,pool,writeJson}=await import('../lab/util.mjs');
const {probe}=await import('./probe.mjs');
const root=path.resolve(process.env.INTERACTIVE||'out/interactive');
const patternRe=filterRegex(pattern, 'fixture filter');
const pages=JSON.parse(fs.readFileSync(root+'/manifest.json')).filter(p=>patternRe.test(p.id));
if(!pages.length)throw Error('No matching fixtures');
const file=(p,phase,who=ref?'chrome':label)=>root+'/input/'+who+'/'+p.id+'-'+phase;

function keyPacket(key){
  const special={Tab:['Tab',9],ArrowDown:['ArrowDown',40],Enter:['Enter',13],
    '@':['Digit2',50],'.':['Period',190],'-':['Minus',189]};
  const [code,windowsVirtualKeyCode]=special[key]||[/\d/.test(key)?'Digit'+key:'Key'+key.toUpperCase(),key.toUpperCase().charCodeAt(0)];
  return {key,code,windowsVirtualKeyCode,modifiers:key==='@'?8:0};
}

async function drive(page,p){
  const packets=[];
  async function send(method,params){
    packets.push([method,params]);
    await page.send(method,params);
  }
  async function key(k){
    const text=k.length===1?k:k==='Enter'?'\r':'';
    const common=keyPacket(k);
    await send('Input.dispatchKeyEvent',{type:text?'keyDown':'rawKeyDown',...common,text,unmodifiedText:text});
    await send('Input.dispatchKeyEvent',{type:'keyUp',...common});
  }
  async function click(id){
    const [x,y]=await page.eval(`(()=>{const r=document.getElementById(${jsLiteral(id)}).getBoundingClientRect();
      if(!r.width||!r.height)throw Error("No target area");
      return [Math.floor(r.x+r.width/2),Math.floor(r.y+r.height/2)]})()`);
    if(x<0||y<0||x>=p.width||y>=p.height)throw Error('Outside viewport: '+id);
    for(const type of ['mouseMoved','mousePressed','mouseReleased']){
      const moved=type==='mouseMoved';
      await send('Input.dispatchMouseEvent',{type,x,y,button:moved?'none':'left',
        buttons:type==='mousePressed'?1:0,clickCount:moved?0:1});
    }
  }
  if(!ref){
    const replay=JSON.parse(fs.readFileSync(file(p,'packets','chrome')+'.json'));
    for(const [method,params] of replay){
      if(!['Input.dispatchMouseEvent','Input.dispatchKeyEvent'].includes(method))throw Error('Bad input trace');
      await send(method,params);
    }
    return;
  }
  for(const [id,value] of p.action){
    if(id==='price'){
      // Reach the native select through the tab order instead of opening
      // an OS menu that is outside the page's CDP target.
      if(await page.eval("document.activeElement.id!=='stock'"))await key('Tab');
      await key('Tab');
      if(await page.eval('document.activeElement.id')!==id)throw Error('Select focus');
      const values=await page.eval("Array.from(document.querySelectorAll('#price option'), option => option.value)");
      const count=values.indexOf(String(value));
      if(count<0) throw Error('Unknown price option');
      for(let i=0;i<count;i++)await key('ArrowDown');
    }else{
      await click(id);
      if(value!==undefined)for(const ch of value)await key(ch);
    }
  }
  writeJson(file(p,'packets')+'.json',packets);
}

async function snapshot(page,p,phase){
  const data=JSON.parse(await page.eval(probe));
  data.focus=await page.eval('document.activeElement&&document.activeElement.id');
  const image=await page.send('Page.captureScreenshot',{format:'png'});
  const dest=file(p,phase);
  writeJson(dest+'.json',data);
  fs.writeFileSync(dest+'.png',Buffer.from(image.data,'base64'));
  return data;
}

const files=new Map(pages.map(p=>['/'+p.id,fs.readFileSync(root+'/pages/'+p.id+'.html')]));
const server=http.createServer((req,res)=>{
  const body=files.get(req.url);
  res.writeHead(body?200:404,{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'no-store'});
  res.end(body);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
let browser,errors=0,done=0;
async function run(p){
  let page,phase='before';
  const exceptions=[];
  try{
    page=await withTimeout(browser.page(p),10000,'create page');
    await withTimeout((async()=>{
      page.on('Runtime.exceptionThrown',e=>exceptions.push(e.exceptionDetails.text));
      await page.send('Page.enable');
      await page.send('Runtime.enable');
      await page.send('Emulation.setDeviceMetricsOverride',{width:p.width,height:p.height,deviceScaleFactor:1,mobile:false});
      const loaded=new Promise(r=>page.on('Page.loadEventFired',r));
      await page.send('Page.navigate',{url:origin+'/'+p.id});
      await withTimeout(loaded,10000,'load');
      const before=await snapshot(page,p,'before');
      phase='after';
      await drive(page,p);
      const after=await snapshot(page,p,'after');
      if(exceptions.length)throw Error('Page exception');
      if(ref&&before.text===after.text&&JSON.stringify(before.state)===JSON.stringify(after.state))
        throw Error('No action outcome in reference');
    })(),30000,p.id);
  }catch(e){
    if(++errors<=10)console.error(p.id,phase,e.message.slice(0,120));
    for(const f of phase==='before'?['before','after']:['after']){
      writeJson(file(p,f)+'.json',{error:e.message.slice(0,120)});
      fs.rmSync(file(p,f)+'.png',{force:true});
    }
  }finally{if(page)await withTimeout(page.close(),5000,'close').catch(()=>{});}
  if(++done%40===0)console.log(done,errors+' errors');
}
try{
  browser=await Browser.launch();
  console.log(ref?'chrome':label,browser.version,pages.length+' pages');
  await pool(pages,Number(process.env.JOBS||4),run);
  if(errors)process.exitCode=1;
}finally{
  server.closeAllConnections();
  server.close();
  if(browser)await browser.close();
}
