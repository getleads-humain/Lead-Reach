import {decode,encode} from '../lab/png.mjs';
import {pixels} from './pictures.mjs';

export function documents({site,add,api}) {
  const {plain,page} = site;
  const png = encode({w:16,h:8,data:Buffer.alloc(16*8*4,Buffer.from([255,0,0,255]))});
  const red = page('/red.png',png,'image/png');
  const svg = page('/tile.svg','<svg xmlns="http://www.w3.org/2000/svg" width="16" height="8">'+
    '<rect width="16" height="8" fill="red"/></svg>','image/svg+xml');
  for (const [name,url,selector] of [['svg',svg,'svg'],['png',red,'img']]) {
    add('media/'+name,()=>api('screenshot',{url,selector},buf=>
      pixels(decode(buf),16,8,()=>0xff0000ff),{type:'image/png'}));
  }
  for (const [name,w,h] of [['gray.jpg',160,107],['alpha.webp',120,90],['anim.gif',80,60],['bullet.png',10,10]]) {
    add('media/title/'+name,()=>api('evaluate',{url:plain+'/gen/_assets/'+name,script:'document.title'},name+' ('+w+'×'+h+')'));
  }
  const xhtml = page('/guide.xhtml','<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml">'+
    '<head><title>Guide</title></head><body><h1>Books &amp; maps</h1></body></html>','application/xhtml+xml');
  add('media/xhtml',()=>api('text',{url:xhtml},'Books & maps'));
  add('media/xml-case',()=>api('evaluate',{url:xhtml,script:'[document.contentType,document.querySelector("H1")===null]'},
    ['application/xhtml+xml',true]));
  for (const [kind,content] of [['plain','<b>raw</b>\n\tline two\n'],['json','{"tag":"<script>","id":9}']]) {
    const url = page('/raw.'+kind,content,kind==='json'?'application/json':'text/plain');
    for (const op of ['text','markdown']) add('media/'+kind+'/'+op,()=>api(op,{url},content));
  }

  page('/frame','<body style="margin:0;background:#f00">');
  const url = plain+'/reader';
  for (const [name,markup,width,height,extra] of [
    ['frame','<iframe src="/frame" width="16" height="8" style="border:0;display:block"></iframe>',16,8,{}],
    ['srcdoc',`<iframe srcdoc="<body style='background:red'>" width="16" height="8" style="border:0;display:block"></iframe>`,16,8,{}],
    ['lazy','<div style="height:3000px"></div><img loading="lazy" src="/red.png" style="display:block">',16,3008,{full_page:true}],
    ['eager','<img width="16" height="8" src="/red.png" style="display:block">',16,8,{}]
  ]) {
    const html = '<!doctype html><body style="margin:0">'+markup;
    add('media/'+name,()=>api('screenshot',{url,html,width,height:8,...extra},buf=>
      pixels(decode(buf),width,height,(_,y)=>y<height-8?0xffffffff:0xff0000ff),{type:'image/png'}));
  }

  // W advances from the corpus font hmtx tables (FreeType at 2000 px/em):
  // regular 2071 and bold 2102. Use a straight single glyph, no kerning.
  for (const [font,advance] of [['web.ttf',2071],['web.woff2',2071],['web-bold.woff',2102]]) {
    const html = `<!doctype html><style>@font-face{font-family:Fixture;src:url(/gen/_assets/${font})}
      span{display:inline-block;font:200px/220px Fixture,monospace}</style><span>W</span>`;
    add('fonts/'+font,()=>api('evaluate',{url,html,script:'Math.round(document.querySelector("span").getBoundingClientRect().width)'},
      Math.round(advance/10)));
  }

  page('/change.js','document.querySelector("p").textContent="Dynamic"','text/javascript');
  page('/theme.css','.details{display:none}','text/css');
  const script = '<p>Static</p><script src="/change.js"></script>';
  const style = '<link rel="stylesheet" href="/theme.css"><p>Head<span class="details"> Tail</span></p>';
  for (const block of [false,true]) {
    const key = block?'blocked':'allowed';
    for (const [kind,html,want] of [['script',script,block?'Static':'Dynamic'],['style',style,block?'Head Tail':'Head']]) {
      add('policy/'+kind+'/'+key,()=>api('text',{url,html,block:block?[kind]:[]},want));
    }
    const html = '<body style="margin:0"><img alt="" src="/red.png" width=16 height=8>';
    add('policy/image/'+key,()=>api('screenshot',{url,html,width:16,height:8,block:block?['image']:[]},
      buf=>pixels(decode(buf),16,8,()=>block?0xffffffff:0xff0000ff),{type:'image/png'}));
  }

  const story = 'A paper map shows the entire route at once. Fold it along the river and mark the first crossing.';
  for (const tag of ['article','main']) for (const op of ['text','markdown']) {
    const html = `<nav>Home</nav><${tag}><h1>Maps</h1><p>${story}</p></${tag}><footer>Subscribe</footer>`;
    add('reader/'+tag+'/'+op,()=>api(op,{html,main_only:true},op==='text'?'Maps\n\n'+story:'# Maps\n\n'+story+'\n'));
  }
}
