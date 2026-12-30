"""Read after every journal batch; compare all observations before reporting speed."""
import argparse
import json
from pathlib import Path
from statistics import median
import subprocess
import tempfile

CASES = {
    # Keep a transition alive on the first child of each list. The
    # delay prevents the measured widths from depending on wall time.
    'motion': ("""
      div > span:first-child { transition:width 1s linear 60s }
      main.wide div > span:first-child { width:80px }
      main.wide div > span + span { padding-right:3px }
    """, """
      const root=document.querySelector('main');
      read();
      root.className='wide';
      for(let i=0;i<32;i++){
        root.style.color=i%2?'navy':'teal';
        read();
        if(first.getAnimations().length!==1 || first.offsetWidth!==40) throw Error();
      }
      root.removeAttribute('class');
      read();
    """),
    'mixed': ("""
      aside:has(.new) { margin-top:1px }
      .dialog:focus-within { width:99px }
      span:nth-child(odd) { padding-right:4px }
      span:nth-child(2 of :not(.skip)) { width:53px }
      .new + span { height:33px }
    """, """
      const box=first.parentNode, fresh=document.createElement('span');
      for(let i=0;i<17;i++){
        fresh.className='new';
        box.insertBefore(fresh,second);
        first.className=i%2?'skip':'';
        read();
        box.removeChild(fresh);
        second.style.marginLeft=i+'px';
        read();
      }
    """),
    'ids': ("""
      main:has(#flag) span { padding-right:6px }
      #lead + span { height:17px }
      [title] + span { width:33px }
    """, """
      for(let i=0;i<30;i++){
        first.id='unrelated'+i;
        read();
      }
      first.id='lead'; read();
      first.id='flag'; read();
      first.removeAttribute('id'); first.title='item'; read();
      first.removeAttribute('title'); read();
    """),
    'rules': (''.join('.item%d > .body{margin-left:%dpx}'%(i,i) for i in range(500)), """
      const firstSheet=document.styleSheets[0];
      const added=document.createElement('style');
      added.textContent='span {width:27px}';
      document.head.appendChild(added);
      read();
      for(let i=0;i<32;i++){
        added.sheet.disabled=i%2===0;
        read();
      }
      firstSheet.insertRule('span {padding-right:7px}',0); read();
    """),
    'family': ("""
      main:has(.signal) { padding:5px }
      div:has(.signal) + div { width:240px }
      span[class] + span { margin-top:1px }
      :is(.lead,.mark) ~ span { height:21px }
      span:nth-child(2 of :not(.skip)) { padding-right:8px }
    """, """
      for(let i=0;i<32;i++){
        first.className=['lead','skip','mark',''][i%4];
        read();
      }
      first.className='signal'; read(); first.removeAttribute('class'); read();
    """),
    'root': ('', """
      for(let i=0;i<32;i++){
        document.documentElement.style.setProperty('--extent',(i+9)+'px');
        read();
      }
      second.style.width='var(--extent)'; read();
      document.documentElement.style.setProperty('--extent','62px'); read();
    """),
    'late': ('', """
      const sheet=new CSSStyleSheet();
      for(let i=0;i<32;i++){
        sheet.replaceSync('span {width:'+(i+11)+'px}');
        read();
      }
      document.adoptedStyleSheets=[sheet]; read();
      sheet.replaceSync('span{width:63px}'); read();
    """)
}

def one(exe, url, code):
    script = """(()=>{
      const first=document.querySelector('span'),second=first.nextElementSibling;
      const out=[];
      function read(){
        const st=getComputedStyle(second);
        out.push(st.getPropertyValue('--extent'),st.width,st.paddingRight,second.offsetHeight,second.offsetLeft);
      }
      """ + code + """
      return JSON.stringify(out)
    })()"""
    cmd=[exe,'render','--wait-until','load','--outputs','screenshot,html,text,markdown,data',
         '--script',script,'--json','--timings','--timeout','30000',url]
    page=json.loads(subprocess.check_output(cmd,timeout=45))
    data,t=page['data'],page['timings']
    assert len(json.loads(data['data']))==34*5
    return data,[t.get(stage,0) for stage in ('style','style motion','layout','script','total')]

parser=argparse.ArgumentParser()
parser.add_argument('before',type=Path)
parser.add_argument('after',type=Path)
parser.add_argument('--case',choices=CASES)
parser.add_argument('--pairs',type=int,default=5)
parser.add_argument('--lists',type=int,default=200)
args=parser.parse_args()
assert args.pairs>0 and args.lists>1
print('case build style motion layout script total (nested median ms)')
with tempfile.TemporaryDirectory() as work:
    for case,(css,code) in CASES.items():
        if args.case and args.case!=case:
            continue
        p=Path(work)/'probe.html'
        p.write_text('<!doctype html><style>span{display:block;width:40px;height:7px}'+css+
                     '</style><main>'+'<div><span>a</span><span>b</span></div>'*args.lists+'</main>')
        samples=[[],[]]
        ref=None
        for i in range(args.pairs):
            for j in (i%2,1-i%2):
                data,times=one((args.before,args.after)[j],p.as_uri(),code)
                if ref is None:
                    ref=data
                assert data==ref,'output changed'
                samples[j].append(times)
        for i,batch in enumerate(samples):
            print(case,i,*(round(median(t)/1000,3) for t in zip(*batch)),flush=True)
