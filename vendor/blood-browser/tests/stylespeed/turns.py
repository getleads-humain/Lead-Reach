"""A write/read loop with related and unrelated selectors. Full application.
Verify outputs before timing. Uses only synthetic HTML; no network or private input."""
import argparse
from base64 import b64decode
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
import subprocess
import tempfile

CSS = """
main:has(.signal) { padding:3px }
section:empty + aside { width:20px }
#alarm + aside { width:42px }
section:has([data-extra]) + aside { width:17px }
section { width:180px }
span { display:block; --size:12px; color:blue }
span:nth-child(even) { margin-top:1px }
.hot { color:green }
.hot + span { padding-left:2px }
.hint { --size:15px }
aside { width:34px }
"""
SCRIPT = """
(()=>{
  const list=document.querySelector('section'), after=document.querySelector('aside');
  const a=list.firstElementChild,b=a.nextElementSibling;
  const css=getComputedStyle(a);
  const out=[];
  const scratch=document.createElement('span');
  const mutations=new MutationObserver(()=>{});
  mutations.observe(a,{attributes:true});
  for(let i=0;i<32;i++){
    a.className=i%2?'hint':'';
    a.style.width=(40+i)+'px';
    a.style.color=i%2?'red':'purple';
    out.push(a.offsetWidth,css.width,css.color,css.getPropertyValue('--size'));
    a.className=a.className;
    scratch.setAttribute('data-step',String(i));
    out.push(b.offsetTop,a.getBoundingClientRect().height);
  }
  for(const name of ['hot','signal','hint','']){
    a.className=name;
    out.push(getComputedStyle(b).paddingLeft,list.offsetLeft,css.color);
  }
  list.id='alarm'; out.push(after.offsetWidth); list.id='clear'; out.push(after.offsetWidth);
  a.setAttribute('data-extra','x'); out.push(after.offsetWidth);
  a.removeAttribute('data-extra'); out.push(after.offsetWidth);
  list.insertBefore(scratch,a); out.push(css.marginTop);
  list.removeChild(scratch); out.push(css.marginTop);
  out.push(mutations.takeRecords().length);
  return JSON.stringify(out);
})()
"""
parser = argparse.ArgumentParser()
parser.add_argument('builds', type=Path, nargs='+')
parser.add_argument('--rounds',type=int,default=5)
parser.add_argument('--elements',type=int,default=400)
args = parser.parse_args()
assert args.rounds>0 and args.elements>=2
with tempfile.TemporaryDirectory() as work:
    p=Path(work)/'turns.html'
    p.write_text('<!doctype html><style>'+CSS+'</style><main><section>'
                 +'<span>probe</span>'*args.elements+'</section><aside>result</aside></main>')
    samples={exe:[] for exe in args.builds}
    seen=None
    for j in range(args.rounds):
        for exe in args.builds[::1 if j%2==0 else -1]:
            cmd=[exe,'render','--wait-until','load','--outputs','screenshot,html,text,markdown,data',
                 '--script',SCRIPT,'--json','--timings','--timeout','30000',p.as_uri()]
            result=json.loads(subprocess.check_output(cmd,timeout=45))
            data,t=result['data'],result['timings']
            assert len(json.loads(data['data']))==211
            fingerprint=([data[k] for k in ('html','markdown','text','data')],
                         sha256(b64decode(data['screenshot']['base64'])).digest())
            if seen is None:
                seen=fingerprint
            assert fingerprint==seen, 'output changed'
            samples[exe].append([t.get(k,0) for k in ('style','layout','script','total')])
    print('build style layout script total (median ms, nested)')
    for exe,values in samples.items():
        print(exe, *(round(median(v)/1000,2) for v in zip(*values)))
