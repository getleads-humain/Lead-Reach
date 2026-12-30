// Drive the same converters and Markdown parser as the real gate. This is
// the only input; never interpolate the text of a private page into logs.
import fs from 'node:fs';
import {serve} from '../tests/lab/server.mjs';
import {Pool,capture} from '../tests/lab/chrome.mjs';
import {sha,commit} from '../tests/lab/util.mjs';
import {audit} from './markdown.mjs';
import {bins,names,connect} from './browsers.mjs';
import {drain} from './meter.mjs';
const html='<!doctype html><div>10 &lt;li class="even" style="color: red"&gt;Item 0&lt;/li&gt;</div>';
const s=await serve({mounts:[(_q,res,url)=>{
  if(url.pathname!=='/literal') return false;
  res.writeHead(200,{'content-type':'text/html;charset=utf-8','cache-control':'no-store'});
  res.end(html);
  return true;
}]});
const pool=new Pool(),tmp=fs.mkdtempSync('/tmp/bb-literal-');
try {
  bins.blood=process.argv[2]||bins.blood;
  const p={id:'literal',url:s.origin+'/literal',width:390,height:220,shot:'viewport'};
  const {text}=await pool.use(0,b=>capture(b,p.url,p));
  const outputs={},markdown={};
  for(const name of names) {
    const driver=await connect(name,tmp);
    outputs[name]={markdown:await driver(p,'markdown')};
    markdown[name]=outputs[name].markdown.toString();
  }
  console.log(JSON.stringify({commit:commit(),binary:sha(fs.readFileSync(bins.blood)),
    html,text,markdown,...audit(text,outputs)},null,1));
} finally {
  for(const n of names) await drain(n);
  await pool.close();
  await s.close();
  fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5});
}
