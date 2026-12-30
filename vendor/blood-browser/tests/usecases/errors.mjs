import assert from 'node:assert/strict';

// Exact messages are part of the regression check too. Compare the entire JSON
// error (including correlation to the response header) or all of stderr.
export function errors({site,add,api,cli,serviceURL}) {
  const {plain,secure,proxy:{urls}} = site;
  const html = '<p>Hi</p>';
  const attachment = site.route('/report.pdf',(_,r)=>{
    r.writeHead(200,{'content-type':'application/pdf','content-disposition':'attachment; filename="receipt.pdf"'});
    r.end('%PDF-1.4\n%%EOF\n');
  });
  const bad = 'bad_request';
  for (const [id,path,options,status,code,message] of [
    ['path','/v1/unknown',{},404,'not_found','unknown page endpoint'],
    ['method','/v1/text',{method:'PUT'},405,'method','use GET or POST'],
    ['type','/v1/text',{method:'POST',body:'text'},415,'media_type','use application/json'],
    ['syntax','/v1/text',{method:'POST',headers:{'content-type':'application/json'},body:'{bad'},400,bad,"the body isn't valid JSON"]
  ]) add('errors/http/'+id,async()=>{
    const r = await fetch(serviceURL()+path,{...options,signal:AbortSignal.timeout(10000),redirect:'error'});
    const request_id = r.headers.get('x-request-id');
    assert(request_id);
    assert.deepEqual([r.status,await r.json()],[status,{error:{code,message},request_id}]);
  });
  const ranges = {width:[1,16384],height:[1,16384],timeout_ms:[1,3600000],quality:[1,100],delay_ms:[0,600000]};
  function failure(id,op,body,status,code,message) {
    add('errors/'+id,()=>api(op,body,(out,r)=>{
      const request_id = r.headers.get('x-request-id');
      assert(request_id);
      assert.deepEqual(out,{error:{code,message},request_id});
    },{status,type:'application/json'}));
  }
  for (const [key,[lo,hi]] of Object.entries(ranges)) for (const n of [lo-1,hi+1,0.5]) {
    failure(key+'/'+n,'screenshot',{html,[key]:n},400,bad,`"${key}" must be a whole number from ${lo} to ${hi}`);
  }
  for (const key of ['dark','reduced_motion','full_page','javascript','json','transparent','insecure','http2','print_media','links','images','main_only']) {
    failure(key,'markdown',{html,[key]:'false'},400,bad,`"${key}" must be true or false`);
  }
  for (const [id,body,msg] of [
    ['viewport',{width:9000,height:9000},'the viewport is larger than 67 megapixels'],
    ['format',{format:'tiff'},'"format" is png or jpeg'],
    ['wait',{wait_until:'forever'},'"wait_until" is one of settled, settled-virtual, load, domcontentloaded, networkidle0 and networkidle2'],
    ['header',{headers:{Host:'localhost'}},"the Host header can't be set"],
    ['cookie',{cookies:{name:'x;y'}},'the cookie "name" has ";" or a control character in it'],
    ['session',{session:'a b'},'"session" is up to 128 letters, digits and -_.~'],
    ['block',{block:['movie']},`can't block "movie"; choose from image, font, style, script and media`],
    ['proxy',{proxy:'ftp://127.0.0.1'},'a proxy is an http://, https://, socks5:// or socks5h:// URL'],
    ['action',{actions:[{type:'#q'}]},'a "type" action needs "text" too'],
    ['typo',{widht:200},'unknown field "widht"; did you mean "width"?'],
    ['selector',{selector:'['},'not a selector: [']
  ]) failure(id,'screenshot',{html,...body},400,bad,msg);
  failure('duplicate','render',{html,outputs:['markdown','markdown']},400,bad,'duplicate output');
  failure('scroll-zero','text',{html,actions:[{scroll:{y:0}}]},400,bad,'scroll needs a nonzero delta');
  failure('select-value','text',{html,actions:[{select:'#lang'}]},400,bad,'select requires a selector and value');
  failure('fill-value','text',{html,actions:[{fill:'#q'}]},400,bad,'fill requires a selector and value');
  failure('fill-kind','text',{html,actions:[{fill:'p',value:'a'}]},501,'unsupported','Expected a text field');
  failure('check-kind','text',{html,actions:[{check:'p'}]},501,'unsupported','Expected a checkbox or radio button');
  failure('missing','text',{},400,bad,'"url" or "html" is needed');
  failure('spec','extract',{html},400,bad,'"spec" is needed: what to extract');
  failure('script','evaluate',{html},400,bad,'"script" is needed: the JavaScript to evaluate');
  failure('throw','evaluate',{html,script:'throw "offline"'},422,'script_error','offline');
  failure('empty','screenshot',{html,clip:{width:1,height:0}},422,'no_such_element','nothing to show: the area is empty');
  failure('hidden','screenshot',{html:'<p hidden>Hi</p>',selector:'p'},422,'no_such_element','p has no box');
  for (const op of ['text','html','markdown','screenshot','links','metadata','tables']) {
    failure('missing-node/'+op,op,{html,selector:'#lost'},422,'no_such_element','nothing matches #lost');
  }
  failure('file','text',{url:'file:///tmp/absent.html'},403,'blocked','file: is not available over HTTP');
  failure('port','text',{url:'http://127.0.0.1:25/'},403,'blocked','port 25 is not for web pages');
  failure('host','text',{url:plain,block_hosts:['127.0.0.1']},403,'blocked','127.0.0.1 is blocked');
  failure('about','text',{url:'about:config'},400,'bad_url','about:blank is the only about: page');
  failure('attachment','text',{url:attachment},501,'unsupported','a download, not a page');
  failure('loop','text',{url:plain+'/x/redirect-loop'},502,'too_many_redirects','the server redirected more than 20 times');
  for (const [name,msg] of [
    ['garbage','the server did not answer with HTTP'],['bad-chunk','a chunk has no size'],
    ['two-lengths','the response has two different lengths'],['huge-header','the response headers are too large']
  ]) failure('broken/'+name,'text',{url:plain+'/x/raw/'+name},502,'protocol_error',msg);
  for (const [name,msg] of [
    ['expired','The certificate of 127.0.0.1 expired on 2021-01-01.'],
    ['future',"The certificate of 127.0.0.1 isn't valid before 2040-01-01. Is this computer's clock right?"],
    ['wronghost','The certificate is for other.example, not for 127.0.0.1.'],
    ['selfsigned','The certificate of 127.0.0.1 is self-signed: nobody vouches for it.'],
    ['untrusted',`The certificate of 127.0.0.1 leads to "Lab otherca", which isn't a trusted authority. The server may have omitted an intermediate certificate.`]
  ]) failure('cert/'+name,'text',{url:secure(name)+'/'},502,'tls_failed',msg);
  for (const [name,msg] of [
    ['httpAuth','the proxy rejected the credentials'],['httpsAuth','the proxy rejected the credentials'],
    ['socks5Auth','the SOCKS proxy does not accept the user name and password']
  ]) failure('credentials/'+name,'text',{url:plain+'/',proxy:urls[name].replace(/:[^:]*@/,':bad@'),insecure:true},502,'proxy_failed',msg);
  failure('connect','text',{url:secure('good'),proxy:urls.http502},502,'proxy_failed','the proxy refused the connection: 502 Bad Gateway');

  for (const [id,args,status,message] of [
    ['usage',['text'],2,'"url" or "html" is needed (see --help)'],
    ['cookie-file',['text','--html',html,'--cookie-file','missing'],3,'I/O error: No such file or directory missing'],
    ['urls-file',['text','--urls-file','missing'],3,'I/O error: No such file or directory missing'],
    ['load',['text',plain+'/x/raw/garbage'],4,'page 1: protocol_error: the server did not answer with HTTP'],
    ['timeout',['text','--delay-ms','5000','--timeout','150','--html',html],5,'page 1: timeout: gave up waiting for the requested delay'],
    ['selector',['text','--selector','#lost','--html',html],6,'page 1: no_such_element: nothing matches #lost'],
    ['download',['html',attachment],6,'page 1: unsupported: a download, not a page'],
    ['script',['eval','--script','throw "offline"','--html',html],6,'page 1: script_error: offline']
  ]) add('exit/'+id,async()=>{
    const c = await cli(args);
    assert.deepEqual([c.code,c.stderr,c.stdout.toString()],[status,'blood-browser: '+message+'\n','']);
  });
}
