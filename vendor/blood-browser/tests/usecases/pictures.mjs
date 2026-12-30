import assert from 'node:assert/strict';
import {decode} from '../lab/png.mjs';

export function pixels({w,h,data},width,height,color) {
  assert.deepEqual([w,h],[width,height]);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const actual = data.readUInt32BE((y*w+x)*4);
    const expected = color(x,y);
    if (actual!==expected) assert.fail(`pixel ${x},${y} RGBA ${actual.toString(16)} expected ${expected.toString(16)}`);
  }
}

// Independent integer geometry; device pixel boundaries even at 1.5x.
const scene = `<!doctype html><style>
body{margin:0}
main{height:160px;padding-top:8px}
#badge{height:24px;width:32px;margin-left:12px;background:#ff0000}
@media(min-width:100px){#badge{width:64px}}
@media(prefers-color-scheme:dark){#badge{background:#0000ff}}
@media(prefers-reduced-motion:reduce){#badge{margin-left:24px}}
@media print{#badge{height:40px}}
footer{background:#00ff00;height:12px}
</style><main><div id="badge"></div></main><footer></footer>`;

export function pictures({add,api,run}) {
  for (const [width,height] of [[80,96],[128,64],[100,100]])
    for (const scale of [1,1.5,2])
      for (const dark of [false,true]) for (const reduced_motion of [false,true])
        for (const print_media of [false,true]) for (const transparent of [false,true]) {
          const left = reduced_motion?24:12, w = width>=100?64:32, h = print_media?40:24;
          const clip = {x:20,y:12,width:56,height:48};
          for (const [mode,opts,X,Y,W,H] of [
            ['viewport',{},0,0,width,height],
            ['full',{full_page:true},0,0,width,180],
            ['element',{selector:'#badge'},left,8,w,h],
            ['clip',{clip},20,12,56,48]
          ]) {
            const id = ['pixels',mode,width+'x'+height,scale+'x',dark?'dark':'light',
              reduced_motion?'reduce':'normal',print_media?'print':'screen',transparent?'alpha':'white'].join('/');
            const body = {html:scene,viewport:{width,height,scale},dark,reduced_motion,print_media,transparent,...opts};
            add(id,()=>api('screenshot',body,buf=>pixels(decode(buf),W*scale,H*scale,(u,v)=>{
              const x = X+u/scale, y = Y+v/scale;
              if (y>=168) return 0x00ff00ff;
              if (x>=left && x<left+w && y>=8 && y<8+h) return dark?0x0000ffff:0xff0000ff;
              return transparent?0:0xffffffff;
            }),{type:'image/png'}));
          }
        }
  // 8-pixel aligned black/white blocks have no AC or chroma to quantize.
  for (const quality of [80,100]) for (const scale of [1,2]) {
    const body = {html:'<body style="margin:0"><div style="background:black;height:24px"></div>',
      width:96,height:48,scale,quality,format:'jpeg'};
    add('jpeg/'+quality+'/'+scale,()=>api('screenshot',body,async input=>{
      const c = await run('convert',['jpeg:-','-depth','8','rgba:-'],{input});
      assert.equal(c.code,0,c.error||c.stderr);
      const frame = input.indexOf(Buffer.from([0xff,0xc0]));
      assert(frame>=0);
      pixels({w:input.readUInt16BE(frame+7),h:input.readUInt16BE(frame+5),data:c.stdout},
        96*scale,48*scale,(_,y)=>y<24*scale?0x000000ff:0xffffffff);
    },{type:'image/jpeg'}));
  }
}
