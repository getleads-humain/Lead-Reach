// Regression fixtures for a missed refresh and an idle DOM with
// continuously rearmed frames. No network or external inputs.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
const exec=promisify(execFile),bin=process.argv[2];
async function job(script,probe){
  const html='<p id="a">ready</p><script>const item=document.getElementById("a");const busy=ms=>{const t=performance.now();while(performance.now()-t<ms){}};addEventListener("load",()=>{'+script+'})</script>';
  const {stdout}=await exec(bin,['render','http://example.test/','--html',html,'--outputs','screenshot,data','--script',probe,'--settle-ms','650','--timeout','4200','--json','--timings'],{timeout:8000});
  return JSON.parse(stdout);
}
const late=await job(`
  window.framesSeen=[];
  requestAnimationFrame(t=>framesSeen.push(t));
  busy(42);
  requestAnimationFrame(t=>framesSeen.push(t));
  busy(40);
`,'framesSeen');
const idle=await job(`
  window.seen=0;
  new MutationObserver(()=>seen++).observe(item,{attributes:true});
  function loop(){
    item.setAttribute('class','fixed');
    item.getBoundingClientRect();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
`,'seen');
console.log('frame stamps',late.data.data,'observer deliveries',idle.data.data,'settlement ms',Math.round(idle.timings['settle span']/1000));
assert.equal(late.data.data.length,2);
assert.equal(late.data.data[0],late.data.data[1]);
assert.ok(idle.data.data>1);
assert.ok(!idle.notes.includes('page did not settle'));
const changing=await job(`
  window.n=0;
  function loop(){
    item.textContent=String(++n);
    if(n===6){item.textContent='finished';return}
    busy(38);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
`,'item.textContent');
assert.equal(changing.data.data,'finished');

// An infinite script animation has no final frame: two seconds of page time end it, whatever it writes. A list that
// goes on filling up is content, and only the cut-off ends that.
async function moving(work) {
  const html=`<p id="a">moving</p><script>
    const a=document.querySelector('#a');let n=0;
    function frame(){n++;${work};requestAnimationFrame(frame)}
    requestAnimationFrame(frame);
  </script>`;
  const args=['text','http://example.test/','--html',html,'--settle-ms','3500','--timeout','6000','--json','--timings'];
  return JSON.parse((await exec(bin,args,{timeout:8000})).stdout);
}
const cut=r=>r.notes.includes('page did not settle');
assert.ok(!cut(await moving("a.style.transform='translateX('+n+'px)'")));
assert.ok(!cut(await moving("a.textContent=String(n)")));
assert.ok(cut(await moving("a.append(document.createElement('i'))")));
console.log('motion: styles and text end after two seconds, a growing list at the cut-off');
