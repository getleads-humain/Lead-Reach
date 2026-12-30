import assert from 'node:assert/strict';
import {decode} from '../lab/png.mjs';
import {pixels} from './pictures.mjs';

export function bundle({api,cli,add}) {
  const selector = 'main';
  const html = `<!doctype html><style>main{width:24px;height:24px;color:transparent;background:red}
    main.paid{background:blue}</style><select><option>open</option><option>paid</option></select>
    <main>Due</main><script>
    document.querySelector('select').addEventListener('change',e=>{
      const tag=document.querySelector('main');
      tag.className=e.target.value;tag.textContent='Paid'
    })
    </script>`;
  for (const [mode,actions,word,markup,color] of [
    ['due',[],'Due','<main>Due</main>',0xff0000ff],
    ['paid',[{select:'select',value:'paid'},{wait_for:'main.paid'}],'Paid','<main class="paid">Paid</main>',0x0000ffff]
  ]) {
    for (const outputs of [['markdown','html'],['screenshot','markdown'],['html','screenshot'],['screenshot','markdown','html']]) {
      const id = 'bundle/'+mode+'/'+outputs.join('+');
      function check(out) {
        assert.deepEqual(Object.keys(out).sort(),[...outputs].sort());
        if (outputs.includes('markdown')) assert.equal(out.markdown,word+'\n');
        if (outputs.includes('html')) assert.equal(out.html,markup);
        if (outputs.includes('screenshot')) {
          const {base64,...info} = out.screenshot;
          assert.deepEqual(info,{content_type:'image/png',width:24,height:24});
          pixels(decode(Buffer.from(base64,'base64')),24,24,()=>color);
        }
      }
      add(id+'/api',()=>api('render',{html,selector,outputs,actions},check));
      add(id+'/cli',async()=>{
        const c = await cli(['render','--html',html,'--selector',selector,'--outputs',outputs.join(','),'--actions',JSON.stringify(actions)]);
        assert.equal(c.code,0,c.stderr);
        check(JSON.parse(c.stdout));
      });
    }
  }
  for (const y of [16,48,64]) {
    const html = '<body style="margin:0"><div style="height:64px"></div><div style="height:64px;background:red"></div>';
    add('scroll/'+y,()=>api('screenshot',{html,width:64,height:64,actions:[{scroll:{y}}]},
      b=>pixels(decode(b),64,64,(_,v)=>v+y<64?0xffffffff:0xff0000ff),{type:'image/png'}));
  }
}
