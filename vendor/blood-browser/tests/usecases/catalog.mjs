import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const shops = [
  ['en','Pantry','Tea','Coffee, dark'],
  ['fr','Épicerie','Café','Thé "Earl Grey"'],
  ['ja','八百屋','苺','りんご'],
  ['ar','السوق','تمر','تفاح']
];
const spec = {
  title:'h1', absent:'.sold-out',
  rows:{selector:'table tbody tr',all:true,fields:{
    id:{attr:'data-id',type:'number'},
    item:{selector:'a',fields:{label:{},url:{attr:'href',absolute:true}}},
    price:{selector:'td:last-child',regex:'USD ([0-9.]+)',group:1,type:'number'}
  }}
};
const csv = s => /[",]/.test(s) ? '"'+s.replaceAll('"','""')+'"' : s;

function cliArgs(op,url,opts) {
  const args = [op,url];
  for (const [k,v] of Object.entries(opts)) {
    if (k==='javascript' && !v) args.push('--no-js');
    else {
      args.push('--'+k.replaceAll('_','-'));
      if (v!==true) args.push(typeof v==='string'?v:JSON.stringify(v));
    }
  }
  return args;
}

export function catalog({site,add,api,cli,tmp}) {
  for (const [lang,title,a,b] of shops) {
    const link = i => site.h2+'/'+lang+'/item/'+i;
    const items = [[a,'12.50'],[b,'8.00']];
    const rows = items.map(([name,price],i)=>
      `<tr data-id="${i+1}"><td><a rel="nofollow" href="${link(i)}">${name}</a></td><td>USD ${price}</td></tr>`).join('');
    const description = 'Weekly specials';
    const ld = {'@type':'Store',name:title};
    const head = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${title}</title>
      <meta name="description" content="${description}"><meta property="og:title" content="${title}">
      <link rel="canonical" href="${link(0)}"><script type="application/ld+json">${JSON.stringify(ld)}</script></head>`;
    const content = `<h1>${title}</h1><p id="offer">Today: <strong>${a}</strong>.</p><p hidden>Expired</p>`+
      `<table id="stock"><thead><tr><th>Item</th><th>Price</th></tr></thead><tbody>${rows}</tbody></table>`;
    const data = [['Item','Price'],...items.map(([name,p])=>[name,'USD '+p])];
    // Expectations describe the records, not another traversal of the supplied HTML.
    const outputs = [
      ['html',{selector:'h1'},'<h1>'+title+'</h1>'],
      ['text',{selector:'#offer'},'Today: '+a+'.'],
      ['markdown',{selector:'#offer'},'Today: **'+a+'**.\n'],
      ['markdown',{selector:'tbody a'},'['+a+']('+link(0)+')\n','destination'],
      ['links',{},items.map(([text],i)=>({text,url:link(i),internal:false,rel:'nofollow'}))],
      ['metadata',{}, {title,description,language:lang,canonical:link(0),author:'',published:'',modified:'',
        robots:'',open_graph:{title:[title]},twitter:{},icons:[],feeds:[],alternates:[],json_ld:[ld],microdata:[]}],
      ['extract',{spec},{title,absent:null,rows:items.map(([label,price],i)=>({
        id:i+1,item:{label,url:link(i)},price:Number(price)
      }))}],
      ['extract',{spec:{offers:{selector:'#offer',type:'html'},names:{selector:'tr a',all:true}}},
        {offers:'Today: <strong>'+a+'</strong>.',names:[a,b]},'inner'],
      ['tables',{},[data]],
      ['tables',{format:'csv'},data.map(row=>row.map(csv).join(',')+'\r\n').join(''),'csv'],
      ['evaluate',{script:'Array.from(document.querySelectorAll("tbody tr"), row => Number(row.lastChild.textContent.slice(4))).reduce((sum,n) => sum+n,0)'},20.5]
    ];
    const render = 'document.querySelector("main").innerHTML='+JSON.stringify(content);
    for (const [mode,initial,script,wait] of [
      ['server',content,'',{}],
      ['nojs',content,'document.querySelector("main").remove()', {javascript:false}],
      ['inline','',render,{}],
      ['timer','','setTimeout(function(){'+render+'},15)',{wait_for:'#stock'}],
      ['promise','','Promise.resolve().then(function(){'+render+'})',{wait_function:'!!document.querySelector("#stock")'}]
    ]) {
      const file = lang+'-'+mode+'.html';
      const html = head+'<body><nav>Menu</nav><main>'+initial+'</main><script>'+script+'</script></body></html>';
      const url = site.page('/'+file,html);
      fs.writeFileSync(tmp+'/'+file,html);
      const fileURL = pathToFileURL(tmp+'/'+file).href;
      for (const [source,input] of [
        ['post',{url}],['get',{url}],['literal',{html}],['file',{url:fileURL}],
        ['base64',{url:'data:text/html;base64,'+Buffer.from(html).toString('base64')}],
        ['percent',{url:'data:text/html;charset=utf-8,'+encodeURIComponent(html)}]
      ]) {
        for (const [op,options,want,tag] of outputs) {
          if (mode==='nojs' && op==='evaluate') continue;
          const id = ['catalog',lang,mode,source,op,tag].filter(Boolean).join('/');
          const opts = {...wait,...options};
          if (source==='file') add(id,async()=>{
            const c = await cli(cliArgs(op,fileURL,opts));
            assert.equal(c.code,0,c.stderr);
            const out = c.stdout.toString();
            assert.deepEqual(typeof want==='string'?out:JSON.parse(out),want);
          });
          else {
            if (source==='get' && opts.spec) opts.spec = JSON.stringify(opts.spec);
            add(id,()=>api(op,{...input,...opts},want,{get:source==='get',type:tag==='csv'?'text/csv':undefined}));
          }
        }
      }
    }
  }
}
