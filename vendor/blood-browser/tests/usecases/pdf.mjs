import assert from 'node:assert/strict';

// Check actual page boxes and searchable text, not the presence of a PDF header.
export async function receipt(input,run,landscape=false) {
  const info = await run('pdfinfo',['-'],{input,env:{LC_ALL:'C'}});
  assert.equal(info.code,0,info.error||info.stderr);
  const props = info.stdout.toString();
  assert.match(props,/^Pages:\s+1$/m);
  assert.match(props,landscape?/^Page size:\s+792 x 612 pts/m:/^Page size:\s+612 x 792 pts/m);
  const result = await run('pdftotext',['-','-'],{input});
  assert.equal(result.code,0,result.error||result.stderr);
  assert.equal(result.stdout.toString(),'Receipt\nOrder 56\n\n\f');
}

export function printCases({site,add,api,cli,run}) {
  const html = '<h1>Receipt</h1><p>Order 56</p><style>@media print{small{display:none}}</style><small>Screen</small>';
  const url = site.page('/order',html);
  for (const landscape of [false,true]) for (const literal of [false,true]) {
    const id = 'pdf/'+(landscape?'landscape':'portrait')+'/'+(literal?'literal':'url');
    add(id+'/api',()=>api('pdf',{...(literal?{html}:{url}),...(landscape?{landscape:true}:{})},buf=>receipt(buf,run,landscape),{type:'application/pdf'}));
    add(id+'/cli',async()=>{
      const c = await cli(['pdf',...(landscape?['--landscape']:[]),...(literal?['--html',html]:[url])]);
      assert.equal(c.code,0,c.stderr);
      await receipt(c.stdout,run,landscape);
    });
  }
}
