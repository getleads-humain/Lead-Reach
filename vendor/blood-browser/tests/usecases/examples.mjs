// Source for docs/examples.md. Execute the actual shell spelling in a disposable cwd.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {pixels} from './pictures.mjs';
import {decode} from '../lab/png.mjs';

const quote = s => "'"+s.replaceAll("'","'\\''")+"'";
const json = value => b => assert.deepEqual(JSON.parse(b),value);
const image = (w,h,rgba) => b => pixels(decode(b),w,h,()=>rgba);
const a = [];
function example(label,cmd,want,file) {
  a.push({label,cmd,check:typeof want==='function'?want:b=>assert.equal(b.toString(),want),file});
}
function local(label,args,want,file) {
  example(label,'blood-browser '+args,want,file);
}
function service(label,op,body,want,file) {
  const cmd = `curl -fsS "$BB/v1/${op}" -H 'Content-Type: application/json' -d ${quote(JSON.stringify(body))}`;
  example(label,cmd+(file?' -o '+file:''),want,file);
}

const table = '<table><tr><th>Item<th>USD<tr><td>Tea<td>4</table>';
const article = 'A paper map shows the entire route at once. Fold it along the river and mark the first crossing.';
const blue = '<body style="margin:0;background:blue">';
const card = '<div id=card style="width:48px;height:24px;background:red"></div>';
const inline = '<p>Draft</p><script>document.querySelector("p").textContent="Final"</script>';
const form = '<input><button onclick="this.nextElementSibling.textContent=this.previousElementSibling.value">Save</button><p id=out></p>';
const items = '<ul><li data-id=6>Tea<li data-id=7>Coffee</ul>';
const spec = {items:{selector:'li',all:true,fields:{id:{attr:'data-id',type:'number'},name:{}}}};
const rows = {items:[{id:6,name:'Tea'},{id:7,name:'Coffee'}]};

local('Turn an article into Markdown',`markdown --html '<h1>Field notes</h1><p>Take <strong>care</strong>.</p>'`,
  '# Field notes\n\nTake **care**.\n');
local('Skip navigation and the footer',`text --main-only --html '<nav>Home</nav><article><p>${article}</p></article><footer>Subscribe</footer>'`,article);
local('Read just one section',`text --selector '#total' --html '<p>Order</p><p id=total>USD 19</p>'`,'USD 19');
local('Get rendered markup',`html --selector p --html '${inline}'`,'<p>Final</p>');
local('Read without running scripts',`text --no-js --html '${inline}'`,'Draft');
local('Resolve relative links against a base URL without fetching it',`links --html '<a href="/news">Read</a>' http://localhost/`,
  json([{url:'http://localhost/news',text:'Read',rel:'',internal:true}]));
local('Keep labels but omit link destinations',`markdown --no-links --html '<a href="http://localhost/news">Today</a>'`,'Today\n');
local('Read UTF-8 data from a URL',`text 'data:text/plain;charset=utf-8,Caf%C3%A9%20menu'`,'Café menu');
example('Create and read a local file',`printf '%s' '<p>Local</p>' > local.html && blood-browser text "file://$PWD/local.html"`,'Local');
local('Extract records with numeric IDs',`extract --spec '${JSON.stringify(spec)}' --html '${items}'`,json(rows));
local('Read a table as JSON',`tables --html '${table}'`,json([[['Item','USD'],['Tea','4']]]));
local('Export CSV to a file',`tables --format csv -o prices.csv --html '${table}'`,'Item,USD\r\nTea,4\r\n','prices.csv');
local('Read a JavaScript value',`eval --script 'document.querySelectorAll("li").length' --html '${items}'`,json(2));
local('Wait for a selector added by a timer',`text --wait-for '#ready' --timeout 2000 --html '<body><script>setTimeout(()=>document.body.innerHTML="<p id=ready>Done</p>",20)</script>'`,'Done');
local('Capture a small viewport',`screenshot --viewport 320x180 --html '${blue}' -o viewport.png`,image(320,180,0x0000ffff),'viewport.png');
local('Capture an element at twice the resolution',`screenshot --scale 2 --selector '#card' --html '${card}' -o card.png`,image(96,48,0xff0000ff),'card.png');
local('Include content below the fold',`screenshot --viewport 96x48 --full-page --html '<body style="margin:0"><div style="background:red;height:240px"></div>' -o tall.png`,image(96,240,0xff0000ff),'tall.png');
local('Preserve transparency',`screenshot --transparent --viewport 64x64 --html '<body style="margin:0">${card}' -o clear.png`,
  b=>pixels(decode(b),64,64,(x,y)=>x<48 && y<24?0xff0000ff:0),'clear.png');
local('Capture a dark theme',`screenshot --viewport 96x48 --dark --html '<style>@media(prefers-color-scheme:dark){body{background:black}}</style>' -o dark.png`,image(96,48,0x000000ff),'dark.png');
local('Return Markdown and HTML from the same document',`render --outputs markdown,html --selector h1 --html '<h1>News</h1>'`,
  json({markdown:'# News\n',html:'<h1>News</h1>'}));

service('Send HTML and read Markdown','markdown',{html:'<h2>Notes</h2>'},'## Notes\n');
service('Get page metadata including JSON-LD','metadata',{html:'<title>Maps</title><script type=application/ld+json>{"name":"Maps"}</script>'},
  json({title:'Maps',description:'',canonical:'',language:'',author:'',published:'',modified:'',robots:'',open_graph:{},twitter:{},icons:[],feeds:[],alternates:[],json_ld:[{name:'Maps'}],microdata:[]}));
service('Extract nested fields','extract',{html:items,spec},json(rows));
service('Evaluate at a mobile viewport','evaluate',{html:'<body>',viewport:{width:375,height:812},script:'[innerWidth,innerHeight]'},json([375,812]));
service('Wait for an expression','text',{html:'<p>Pending</p><script>setTimeout(()=>document.querySelector("p").textContent="Ready",20)</script>',
  wait_function:'document.querySelector("p").textContent==="Ready"',timeout_ms:2000},'Ready');
service('Type and click','text',{html:form,actions:[{type:'input',text:'Kyoto'},{click:'button'}],selector:'p'},'Kyoto');
service('Choose an option and read its value','evaluate',{html:'<select><option>Tea<option>Coffee</select>',
  actions:[{select:'select',value:'Coffee'}],script:'document.querySelector("select").value'},json('Coffee'));
service('Choose reduced motion','text',{html:'<style>@media(prefers-reduced-motion:reduce){i{display:none}}</style><p>Read<i> more</i></p>',reduced_motion:true},'Read');
service('Clip a rectangle','screenshot',{html:blue,clip:{x:12,y:16,width:64,height:32}},image(64,32,0x0000ffff),'clip.png');
service('Run a script before gathering two outputs','render',{html:'<p>Draft</p>',actions:[{evaluate:'document.querySelector("p").textContent="Final"'}],
  selector:'p',outputs:['html','markdown']},json({html:'<p>Final</p>',markdown:'Final\n'}));

function markdown() {
  const doc = ['# 30 tested examples','',
    'Use a POSIX shell in a scratch directory with `blood-browser` on PATH. The examples use',
    'local inputs and overwrite the files they name. For a live page substitute a URL for',
    '`--html …` or use the JSON field `url` instead of `html`.','','## Command line',''];
  a.forEach(({label,cmd},i)=>{
    if (i===20) doc.push('## HTTP service','',
      'Start `blood-browser serve` in another terminal. In this shell set',
      '`BB=http://127.0.0.1:9222`. These examples use curl and the default loopback configuration.','');
    doc.push('### '+(i+1)+'. '+label,'','```sh',cmd,'```','');
  });
  return doc.join('\n')+'From a checkout, verify these commands with `tests/usecases/run --match ^examples/`.\n';
}

if (process.argv[1]===fileURLToPath(import.meta.url)) process.stdout.write(markdown());

export function examples({add,tmp,bin,run,serviceURL,shell}) {
  assert.equal(a.length,30);
  assert.equal(fs.readFileSync(new URL('../../docs/examples.md',import.meta.url),'utf8'),markdown(),
    'regenerate docs/examples.md from tests/usecases/examples.mjs');
  if (bin.includes('/')) fs.symlinkSync(bin,tmp+'/blood-browser');
  a.forEach(({cmd,check,file},i)=>add('examples/'+(i+1),async()=>{
    const env = {PATH:tmp+':'+process.env.PATH,BB:serviceURL()};
    const c = await shell(cmd,{env,cwd:tmp,timeout:10000});
    assert.equal(c.code,0,c.stderr);
    check(file?fs.readFileSync(tmp+'/'+file):c.stdout);
  }));
}
