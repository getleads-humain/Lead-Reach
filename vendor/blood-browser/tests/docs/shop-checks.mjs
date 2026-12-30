// The first five newcomer jobs run the exact shell and Python in the shop guide.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {decode} from '../lab/png.mjs';
import {run} from '../lab/util.mjs';

export const shopChecks = [
  'shop-server',
  (out,cwd,env)=>{
    assert.equal(out,'');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(cwd,'products.json'))),{
      products:[['Mint',12.5,'mint'],['Rose',null,'rose'],['Earl Grey',8,'grey']]
        .map(([name,price,key])=>({name,price,url:env.SHOP_URL+'/product/'+key}))
    });
  },
  (out,cwd)=>{
    assert.equal(out,'Welcome');
    const jar=path.join(cwd,'member-cookies.json');
    assert.equal(fs.statSync(jar).mode & 0o077,0);
    assert(JSON.parse(fs.readFileSync(jar)).some(c=>c.name==='member' && c.http_only));
    assert.equal(fs.readFileSync(path.join(cwd,'orders.csv'),'utf8'),
      'Order,Item,Units\r\n701,Mint,2\r\n702,"Tea, loose",1\r\n');
  },
  'Skipped 503\nSold out -> Available\n',
  (_,cwd)=>{
    for (const [i,rgb] of ['c8eed1','f8caca','cccccc'].entries()) {
      const {w,h,data}=decode(fs.readFileSync(path.join(cwd,'item-'+(i+1)+'.png')));
      assert.deepEqual([w,h],[320,180]);
      assert.equal(data.subarray(0,3).toString('hex'),rgb);
      assert(data.some((x,i)=>i%4!==3 && x<64),'missing product text');
    }
  },
  async (_,cwd)=>{
    for (const [i,amount] of ['25.00','8.00'].entries()) {
      const pdf='receipt-'+(i+1)+'.pdf';
      const text=await run('pdftotext',[pdf,'-'],{cwd,timeout:5000});
      assert.equal(text.code,0,text.stderr);
      const content=text.stdout.toString();
      assert(content.includes('Invoice '+(701+i)) && content.includes('Paid: USD '+amount),content);
    }
  }
];
