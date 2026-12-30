// Run both engines against one in-memory store. No hosted theme or merchant assets.
import {files} from './theme.mjs';
import {pages} from './pages.mjs';
import {Browser,load,STOP} from '../lab/cdp.mjs';
import {jsLiteral} from '../lab/util.mjs';
import {visual} from '../lab/score.mjs';
import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import http from 'node:http';
const [bin,out]=process.argv.slice(2);
const advance=process.argv.includes('--next');
if(advance) {
  // Exercise the theme's own handlers, not a synthetic scroll offset.
  for(const name of Object.keys(pages)) {
    const file=files.get('/'+name);
    file[1]=file[1].replace('</body>', `<style>.slider{scroll-behavior:auto!important}</style><script>
      window.addEventListener('load',()=>setTimeout(()=>{
        for(const button of document.querySelectorAll('button[name=next]'))
          if(button.getBoundingClientRect().width) button.click();
      },50));
    </script></body>`);
  }
}
if(!bin||!out) throw Error('usage: node compare.mjs BIN OUT');
fs.mkdirSync(out,{recursive:true});
const palettes=[['#bfdce2','#27405d','#eff4ea'],['#e89e62','#ffca46','#673724'],['#cbc9a4','#136566','#b56138'],
 ['#c5c6e0','#203054','#e38159'],['#b4d7cf','#ffecb3','#168a6c']];
function study(i,w) {
  const [a,b,c]=palettes[i], h=i<3?w:w/2;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 400 400" preserveAspectRatio="none">'+
    '<path fill="'+a+'" d="M0 0H400V400H0Z"/><circle fill="'+b+'" r="128" cx="246" cy="210"/>'+
    '<path fill="'+c+'" d="M0 305L300 80L330 400L0 400Z"/></svg>';
}
const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost'), pic=/^\/study-([0-4])\.svg$/.exec(u.pathname);
  const entry=pic?['image/svg+xml',study(+pic[1],Number(u.searchParams.get('w'))||1600)]:files.get(u.pathname);
  if(!entry) {res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':entry[0]});res.end(entry[1]);
});
const selectors={
  fonts:'.banner__heading,.rich-text__heading,.multicolumn h3,.multicolumn p,.rich-text__text p',
  buttons:'.banner__buttons .button,.rich-text__buttons .button,.multicolumn .button',
  media:'.multicolumn-list,.multicolumn-list__item,.multicolumn img,.slideshow img',
  sliders:'main .slider,main .slider-button,main .slider-counter,main .slideshow__slide',
  announcements:'.announcement-bar,.announcement-bar__message,.announcement-bar .slider-button',
  scroll:'.slider'
};
const script=`(selectors=>{const result={};for(const [group,sel] of Object.entries(selectors)){
  result[group]=Array.from(document.querySelectorAll(sel),e=>{
    const b=e.getBoundingClientRect(),s=getComputedStyle(e);
    if(group==='scroll') return [e.scrollLeft,e.clientWidth,e.scrollWidth];
    const v=[b.x,b.y,b.width,b.height];
    if(group==='fonts'){
      let r=document.createRange();r.selectNodeContents(e);
      v.push(parseFloat(s.fontSize),parseFloat(s.fontWeight),r.getBoundingClientRect().width);
    }
    return v;
  });
}
return JSON.stringify(result)})(${jsLiteral(selectors)})`;
function compare(a,b) {
  const counts={};
  for(const key of Object.keys(selectors)) {
    if(!a[key].length||a[key].length!==b[key]?.length) throw Error('missing '+key);
    const good=a[key].filter((r,i)=>r.every((v,k)=>Math.abs(v-b[key][i][k])<=0.5));
    counts[key]=good.length+'/'+a[key].length;
  }
  return counts;
}
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await Browser.launch();
try {
  for(const name of Object.keys(pages)) for(const width of [390,1280]) {
    const url='http://127.0.0.1:'+server.address().port+'/'+name, height=width===390?844:720;
    const prefix=out+'/'+name+'-'+width+(advance?'-next':'');
    const page=await browser.page({width,height});
    const result=await load(page,url,{width,height});
    if(result.errors.length || !result.loaded) throw Error('Chrome load failed: '+result.errors.join(' '));
    if(advance) await new Promise(resolve=>setTimeout(resolve,1000));
    await page.eval(STOP);
    const ref=JSON.parse(await page.eval(script));
    const h=Number(await page.eval('document.documentElement.scrollHeight'));
    const clip={x:0,y:0,width,height:h,scale:1};
    // Full capture can re-snap a carousel. Keep the viewport after clicks,
    // even after layout has reported the target. Synchronize the compositor.
    if(advance) {
      if(!ref.scroll.some(v=>v[0]>0)) throw Error('reference controls did not advance');
      await page.send('Page.captureScreenshot',{format:'png'});
      await page.eval('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))');
    }
    const png=Buffer.from((await page.send('Page.captureScreenshot',advance?{format:'png'}:{format:'png',clip,captureBeyondViewport:true})).data,'base64');
    await page.close();
    const {stdout}=await promisify(execFile)(bin,['render',...(advance?[]:['--full-page']),'--viewport',width+'x'+height,
      '--wait-until','load','--advance-ms','800','--outputs','screenshot,data','--script',script,'--json',url],
      {timeout:30000,maxBuffer:40<<20});
    const got=JSON.parse(stdout).data;
    const img=Buffer.from(got.screenshot.base64,'base64'), dom=JSON.parse(got.data);
    const score=visual(png,img);
    fs.writeFileSync(prefix+'-ref.png',png); fs.writeFileSync(prefix+'.png',img);
    fs.writeFileSync(prefix+'.json',JSON.stringify({ref,dom,score},null,2));
    const groups=compare(ref,dom);
    console.log(name,width,score.visual.toFixed(5),score.size||'same size',groups);
    if(score.size || score.visual<0.99 || Object.values(groups).some(group=>{
      const [ok,total]=group.split('/'); return ok!==total;
    })) process.exitCode=1;
  }
} finally { await browser.close();server.close(); }
