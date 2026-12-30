// Disposable, synthetic HTTP origin for the shop guide and migration tests.
// Demo state only. The visitor has no password and all records are invented.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

export async function shop(port=0) {
  let checks=0;
  const hits=[];
  const server=createServer(async (req,res)=>{
    if (hits.length<10000) hits.push(req.url);
    const url=URL.parse(req.url,'http://127.0.0.1');
    if(!url) {res.writeHead(400);res.end();return;}
    const page=(name,body,code=200,extra={})=>{
      res.writeHead(code,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...extra});
      res.end('<!doctype html><title>'+name+'</title>'+body);
    };
    switch(url.pathname) {
      case '/':
        return page('Tea shop',`<nav>Home</nav><main><h1>Tea</h1>
          <ul id="shelf"></ul><script>
          fetch('/items').then(r=>r.json()).then(items=>{
            const shelf=document.querySelector('#shelf');
            for(const item of items) {
              const row=document.createElement('li');
              row.setAttribute('data-code',item.code);
              row.innerHTML='<a href="/product/'+item.code+'">'+item.name+'</a>'+
                (item.price?'<b>USD '+item.price+'</b>':'');
              shelf.appendChild(row);
            }
            shelf.className='ready';
          });
          </script></main>`);
      case '/search':
        return page('Search',url.searchParams.get('q')==='mint tea'?
          '<h1>Results</h1><a href="/product/mint">Mint</a>':'<h1>No matches</h1>');
      case '/items':
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
        return setTimeout(()=>res.end(JSON.stringify([
          {code:'mint',name:'Mint',price:'12.50'},
          {code:'rose',name:'Rose',price:null},
          {code:'grey',name:'Earl Grey',price:'8.00'}
        ])),35);
      case '/sign-in':
        return page('Sign in',`<form><input id="name"><button>Sign in</button></form>
          <script>
          document.querySelector('form').onsubmit=async event=>{
            event.preventDefault();
            const r=await fetch('/start',{method:'POST',body:document.querySelector('#name').value});
            document.body.innerHTML=await r.text();
          };
          </script>`);
      case '/start': {
        let body='';
        for await(const chunk of req) {
          if(body.length+chunk.length>64) return page('Guest','Access denied',403);
          body+=chunk;
        }
        if(req.method!=='POST'||body!=='demo') return page('Guest','Access denied',403);
        return page('Member','<p id="account">Welcome</p>',200,
          {'Set-Cookie':'member=demo; Path=/; HttpOnly; SameSite=Lax'});
      }
      case '/orders':
        if(!req.headers.cookie?.split('; ').includes('member=demo')) return page('Guest','Sign in first',401);
        return page('Orders','<table><tr><th>Order<th>Item<th>Units<tr><td>701<td>Mint<td>2<tr><td>702<td>Tea, loose<td>1</table>');
      case '/stock':
        checks++;
        if(checks===2) return page('Service unavailable','<p id="stock">Maintenance</p>',503);
        return page('Inventory','<p id="stock">'+(checks===1?'Sold out':'Available')+'</p>');
      case '/product/mint':
      case '/product/rose':
      case '/product/grey': {
        const [name,color,price] = {
          mint:['Mint','#c8eed1','12.50'],rose:['Rose','#f8caca','pending'],grey:['Earl Grey','#cccccc','8.00']
        }[url.pathname.slice(9)];
        return page(name,`<body style="background:${color}"><h1>${name}</h1>
          <p>USD ${price}</p><button id="add">Add to cart</button><output>0</output>
          <script>
          const count=document.querySelector('output');
          document.querySelector('#add').onclick=()=>count.textContent=String(Number(count.textContent)+1);
          </script>`);
      }
      case '/invoice/701':
      case '/invoice/702': {
        const id=url.pathname.slice(-3);
        return page('Invoice '+id,'<h1>Invoice '+id+'</h1><p>Paid: USD '+(id==='701'?'25.00':'8.00')+'</p>');
      }
      case '/shipping':
        return page('Shipping','<nav>Sign in</nav><article><h1>Shipping</h1><p>Leaves in <strong>two days</strong>.</p><a href="/returns">Returns</a></article>');
      case '/returns':
        return page('Returns','<article><h1>Returns</h1><p>Return unopened tins within 30 days.</p></article>');
      default: return page('Not found','Unknown page',404);
    }
  });
  server.listen(port,'127.0.0.1');
  await once(server,'listening');
  return {
    url:'http://127.0.0.1:'+server.address().port,hits,
    close:()=>{ server.close(); server.closeAllConnections(); }
  };
}

if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const site=await shop(Number(process.env.SHOP_PORT||0));
  console.log('export SHOP_URL='+site.url);
}
