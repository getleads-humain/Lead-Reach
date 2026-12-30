import fs from 'node:fs';
import assert from 'node:assert/strict';

export function flows({site,add,api,cli}) {
  const {plain,page,route} = site;
  const js = (path,body) => page(path,body,'text/javascript');
  js('/sum.js','onmessage=e=>postMessage(e.data.reduce((x,y)=>x+y,0))');
  page('/invoice','{"amount":72}','application/json');
  // A buffering implementation would deadlock. Release the tail only after
  // JS has consumed the prefix. One channel per task even under --jobs 64.
  for (const op of ['text','markdown','extract']) {
    let pending;
    route('/feed/'+op,(_,r)=>{
      pending = r;
      r.writeHead(200,{'content-type':'text/plain'});
      r.write('10,');
    });
    route('/ack/'+op,(_,r)=>{
      pending?.end('20,42');
      r.end('ok');
    });
  }
  const tasks = {
    worker:['',`const w=new Worker('/sum.js'); w.onmessage=e=>{done(e.data);w.terminate()};w.postMessage([2,30,40])`,'72'],
    websocket:['',`const ws=new WebSocket('ws://'+location.host+'/ws/echo');
      ws.onopen=()=>ws.send('bid:72'); ws.onmessage=e=>{done(e.data);ws.close()}`,'bid:72'],
    events:['',`const feed=new EventSource('/x/sse?n=3');const list=[];
      feed.onmessage=e=>{list.push(e.data);if(list.length===3){feed.close();done(list.join(' '))}}`,'0 1 2'],
    stream:['',`fetch('/feed/'+location.search.slice(1)).then(async response=>{
      const reader=response.body.getReader(), d=new TextDecoder();let text='';
      for(;;){let x=await reader.read();if(x.done)break;text+=d.decode(x.value,{stream:true});
        if(text==='10,')await fetch('/ack/'+location.search.slice(1))}
      done(text.split(',').reduce((n,s)=>n+Number(s),0))})`,'72'],
    xhr:['',`const req=new XMLHttpRequest();req.open('GET','/invoice');
      req.onload=()=>done(JSON.parse(req.responseText).amount);req.send()`,'72'],
    shadow:['<div id="host"></div>',`let s=document.querySelector('#host').attachShadow({mode:'open'});
      s.innerHTML='<button>Save</button>';s.querySelector('button').onclick=()=>done('Saved');
      document.querySelector('#host').shadowRoot.querySelector('button').click()`,'Saved'],
    spa:['<button>Balance</button>',`document.querySelector('button').onclick=()=>{
      history.pushState({tab:2},'', '/account?tab=balance#total');
      done(location.pathname+' '+new URLSearchParams(location.search).get('tab')+' '+history.state.tab)}`,
      '/account balance 2',[{click:'button'}]],
    infinite:['<div style="height:2500px"></div>',`addEventListener('scroll',()=>{
      if(scrollY>1000)fetch('/invoice').then(x=>x.json()).then(x=>done('Page 2: '+x.amount))})`,
      'Page 2: 72',[{evaluate:'scrollTo(0,2000)'}]],
    form:['<form><input name="q"><button>Go</button></form>',`document.querySelector('form').onsubmit=e=>{
      e.preventDefault();done(new FormData(e.target).get('q'))}`,'été 42',
      [{type:'input',text:'été 42'},{click:'button'}]],
    keyboard:['<input>',`document.querySelector('input').onkeydown=e=>{if(e.key==='Enter')done(e.target.value)}`,
      'Kyoto',[{type:'input',text:'Kyoto'},{press:'Enter'}]],
    fill:['<input value="Osaka">',`document.querySelector('input').onchange=e=>done(e.target.value)`,
      'Kyoto',[{fill:'input',value:'Kyoto'},{press:'Tab'}]],
    uncheck:['<input type="checkbox">',`document.querySelector('input').onchange=e=>{if(!e.target.checked)done('Off')}`,
      'Off',[{check:'input'},{check:'input',checked:false}]],
    ready:['<button>Go</button>',`document.querySelector('button').onclick=()=>setTimeout(()=>{window.ready=true},20)`,
      'Ready',[{click:'button'},{wait_function:'window.ready'},{evaluate:'done("Ready")'}]],
    upload:['<input type="file" name="attachment">',`document.querySelector('input').onchange=e=>{
      const data=new FormData();data.append('attachment',e.target.files[0]);
      fetch('/upload',{method:'POST',body:data}).then(r=>r.text()).then(done)}`,'Received report.txt',
      [{evaluate:`var dt=new DataTransfer();
        dt.items.add(new File(['Order 84'],'report.txt',{type:'text/plain'}));
        var input=document.querySelector('input'); input.files=dt.files;input.dispatchEvent(new Event('change'))`}]]
  };
  route('/upload',async(q,r)=>{
    const chunks=[];
    for await (const b of q) chunks.push(b);
    const boundary = q.headers['content-type']?.split('boundary=')[1];
    const part = 'Content-Disposition: form-data; name="attachment"; filename="report.txt"\r\nContent-Type: text/plain';
    const expected = '--'+boundary+'\r\n'+part+'\r\n\r\nOrder 84\r\n--'+boundary+'--';
    const data = Buffer.concat(chunks).toString();
    r.end(q.method==='POST' && boundary && (data===expected || data===expected+'\r\n')?'Received report.txt':'Bad upload');
  });
  for (const [name,[before,script,want,actions]] of Object.entries(tasks)) {
    const html = `<!doctype html>${before}<h2>Loading</h2><script>
      function done(v){let el=document.querySelector('h2');el.textContent=v;el.id='done'}
      ${script}</script>`;
    const opts = actions ? {actions:[...actions,{wait_for:'#done'}]} : {wait_for:'#done'};
    for (const [op,more,out] of [
      ['text',{selector:'#done'},want],
      ['markdown',{selector:'#done'},'## '+want+'\n'],
      ['extract',{spec:{value:'#done'}},{value:want}]
    ]) {
      const url = page('/task/'+name+'?'+op,html);
      add('flows/'+name+'/'+op,()=>api(op,{url,...opts,...more,timeout_ms:2000},out));
    }
  }

  const load = page('/load',`<p>Loading</p><script>addEventListener('load',()=>{
    document.querySelector('p').textContent='Loaded'})</script>`);
  add('wait/load',()=>api('text',{url:load,wait_until:'load'},'Loaded'));
  const clock = page('/clock',`<p>Loading</p><script>
    function ready(v){document.querySelector('p').textContent=v}
    document.addEventListener('DOMContentLoaded',()=>ready('DOM'));
    addEventListener('load',()=>{ready('Loaded');setTimeout(()=>{ready('Updated');document.querySelector('p').id='ready'},20)})
    </script>`);
  for (const [name,opts,want] of [
    ['settled-virtual',{wait_until:'settled-virtual'},'Updated'],
    ['networkidle',{wait_until:'networkidle'},'Updated'],
    ['function',{wait_function:'document.querySelector("p").id==="ready"'},'Updated'],
    ['delay',{delay_ms:100},'Updated'],['selector',{wait_for:'#ready'},'Updated'],
    ['action-delay',{actions:[{delay_ms:100}]},'Updated']
  ]) add('wait/'+name,()=>api('text',{url:clock,...opts},want));
  const dom = page('/dom','<p>Loading</p><script>document.addEventListener("DOMContentLoaded",()=>document.querySelector("p").textContent="DOM")</script>');
  add('wait/dom',()=>api('text',{url:dom,wait_until:'domcontentloaded'},'DOM'));

  const account = route('/account',(q,r)=>{
    r.setHeader('content-type','text/html');
    r.end('<h1>'+(q.headers.cookie==='member=ada'?'Ada':'Guest')+'</h1>');
  });
  const login = page('/login',`<input><button>Sign in</button><script>
    document.querySelector('button').onclick=()=>fetch('/signin',{method:'POST',body:document.querySelector('input').value})
      .then(r=>r.text()).then(s=>document.body.innerHTML=s)</script>`);
  route('/signin',async(q,r)=>{
    let body='';
    for await (const bytes of q) body+=bytes;
    if (q.method!=='POST'||body!=='ada') return r.end('<h1>Denied</h1>');
    r.writeHead(303,{'set-cookie':'member=ada; Path=/; HttpOnly; SameSite=Lax',location:'/account'});
    r.end();
  });
  const logout = route('/logout',(_,r)=>{
    r.writeHead(302,{'set-cookie':'member=; Max-Age=0; Path=/',location:'/account'});
    r.end();
  });
  add('session/sign-in-revisit-isolate-sign-out',async()=>{
    const session='account';
    await api('text',{url:login,session,actions:[{type:'input',text:'ada'},{click:'button'},{wait_for:'h1'}],timeout_ms:2000},'Ada');
    await api('text',{url:account},'Guest');
    await api('text',{url:account,session:'other'},'Guest');
    await api('evaluate',{url:account,session,script:'[document.cookie,document.querySelector("h1").textContent]'},['','Ada']);
    await api('text',{url:logout,session},'Guest');
    await api('text',{url:account,session},'Guest');
  });
  add('session/ordered-batch',async()=>{
    const slow = plain+'/x/delay/120';
    const c = await cli(['text','-j','2',slow,account]);
    assert.equal(c.code,0,c.stderr);
    const result = c.stdout.toString().trimEnd().split('\n').map(s=>JSON.parse(s));
    assert.deepEqual(result.map(o=>[o.url,o.status,o.content]),[[slow,200,'waited 120'],[account,200,'Guest']]);
  });
}

// Hold a real origin request rather than guessing how long a job stays in
// flight. The second call must fail immediately even with a one-worker pool.
export function sessions({site,add,api,cli,tmp}) {
  add('session/concurrent',async()=>{
    const session = 'shared';
    let arrived;
    const pending = new Promise(resolve=>arrived=resolve);
    const url = site.route('/locked',(q,r)=>arrived(r));
    const first = api('text',{session,url},'Paid');
    const r = await Promise.race([pending,first]);
    assert(r,'job completed before reaching the origin');
    try {
      await api('text',{session,html:'late'},(out,res)=>{
        assert.deepEqual(out,{request_id:res.headers.get('x-request-id'),
          error:{code:'session_busy',message:'wait for the previous request in this session'}});
      },{status:409,type:'application/json'});
    } finally {
      r.setHeader('content-type','text/plain');
      r.end('Paid');
      await first;
    }
  });
  const url = site.route('/private/orders',(q,r)=>{
    r.setHeader('content-type','text/html');
    r.end('<p>'+(q.headers.cookie||'Guest')+'</p>');
  });
  for (const [mode,props,visible,header] of [
    ['path',{path:'/private'},'id=42','id=42'],
    ['outside',{path:'/private-info'},'','Guest'],
    ['httpOnly',{http_only:true},'','id=42'],
    ['expired',{expires:1},'','Guest']
  ]) {
    const cookies = [{name:'id',value:'42',...props}];
    add('session/'+mode,()=>api('evaluate',{url,cookies,script:'[document.cookie,document.querySelector("p").textContent]'},[visible,header]));
  }
  for (const [mode,contents] of [
    ['object','{"id":"42"}'], ['lines','id=42\n'],
    ['netscape','# Netscape HTTP Cookie File\n127.0.0.1\tFALSE\t/\tFALSE\t0\tid\t42\n']
  ]) add('session/cookie-file/'+mode,async()=>{
    const path = tmp+'/'+mode+'.txt';
    fs.writeFileSync(path,contents);
    const c = await cli(['text','--cookie-file',path,url]);
    assert.equal(c.code,0,c.stderr);
    assert.equal(c.stdout.toString(),'id=42');
  });
}
