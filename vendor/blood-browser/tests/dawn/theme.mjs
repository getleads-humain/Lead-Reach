// Local adapter for the sections and Shopify filters used by pages.mjs.
// No requests to a storefront. All theme code comes from a local checkout.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {header,pages} from './pages.mjs';
const lib=createRequire(path.resolve(process.env.DAWN_LIB || '.', 'package.json'));
const {Liquid}=lib('liquidjs');
const dawn=process.env.DAWN_ROOT;
if(!dawn) throw Error('Set DAWN_ROOT to a local Shopify Dawn checkout');
const text=f=>fs.readFileSync(path.join(dawn,f),'utf8');
const read=f=>JSON.parse(text(f));
const asset=f=>text('assets/'+f);
const liquid=new Liquid({strictFilters:true});
const defaults=fields=>Object.fromEntries(fields.filter(x=>x.id).map(x=>[x.id,x.default ?? '']));
const config=read('config/settings_data.json');
const settings={...defaults(read('config/settings_schema.json').flatMap(g=>g.settings||[])),
  ...config.presets[config.current],animations_reveal_on_scroll:false};
const font={family:'Assistant',fallback_families:'sans-serif',style:'normal',weight:400};
settings.type_header_font=settings.type_body_font=font;
const color=hex=> {
  const [red,green,blue]=hex.slice(1).match(/../g).map(c=>parseInt(c,16));
  return {red,green,blue,rgb:[red,green,blue].join(' '),toString:()=>hex};
};
settings.color_schemes=Object.entries(settings.color_schemes).map(([id,s])=>({id,settings:
  Object.fromEntries(Object.entries(s.settings).map(([k,v])=>[k,/^#[a-f0-9]{6}$/i.test(v)?color(v):v]))}));
const gray=(c,p)=>color('#'+Math.max(0,Math.min(255,Math.round(c.red+255*p/100))).toString(16).padStart(2,'0').repeat(3));
const locale=read('locales/en.default.json');
const filters={
  asset_url:file=>file,stylesheet_tag:file=>'<style>'+asset(file)+'</style>',
  inline_asset_content:asset, t:key=>key.split('.').reduce((a,k)=>a?.[k],locale) ?? key,
  color_brightness:c=>(299*c.red+587*c.green+114*c.blue)/1000,
  color_darken:(c,p)=>gray(c,-p), color_lighten:gray,
  placeholder_svg_tag:()=>{throw Error('missing media')},font_face:()=>'',image_url:img=>img,
  image_tag:(img,...opts)=>{
    const args=Object.fromEntries(opts);
    const sizes=String(args.sizes||'100vw').replace(/\s+/g,' ');
    const srcset=String(args.widths).split(',').map(Number).filter(w=>w<=img.width)
      .map(w=>img.src+'?w='+w+' '+w+'w').join(', ');
    return '<img src="'+img.src+'" width="'+img.width+'" height="'+img.height+'" alt="" class="'+
      (args.class||'')+'" sizes="'+sizes+'" srcset="'+srcset+'" loading="'+(args.loading||'eager')+'">';
  }
};
for (const [k,v] of Object.entries(filters)) liquid.registerFilter(k,v);
const render=(source,ctx={})=>liquid.parseAndRenderSync(source
  .replace(/{%-?\s*style\s*-?%}/g,'<style>').replace(/{%-?\s*endstyle\s*-?%}/g,'</style>')
  .replace(/{%-?\s*form\s[^%]+%}[\s\S]*?{%-?\s*endform\s*-?%}/g,''), {settings,...ctx});
const layout=text('layout/theme.liquid');
const styles=render(layout.match(/{% style %}[\s\S]*?{% endstyle %}/)[0]);
const shell=render(layout.slice(layout.indexOf('<body'),layout.indexOf('</main>')+7)
  .replace(/{%-?\s*render 'cart-drawer'\s*-?%}/,'').replace(/{% sections 'header-group' %}/,'HEADER')
  .replace('{{ content_for_layout }}','CONTENT'),{template:{name:'page'}});
function group(t) {
  return t.order.map((id,i)=>{
    const item=t.sections[id], raw=text('sections/'+item.type+'.liquid');
    const [source,fields]=raw.split('{% schema %}');
    const schema=JSON.parse(fields.split('{% endschema %}')[0]);
    const blocks=(item.block_order||[]).map(key=>{
      const b=item.blocks[key], s={...defaults(schema.blocks.find(x=>x.type===b.type).settings),...b.settings};
      if(s.image) {
        const height=item.type==='slideshow'?800:1600;
        s.image={src:'/'+s.image.split('/').pop(),height,width:1600,aspect_ratio:1600/height};
      }
      return {id:key,type:b.type,settings:s};
    });
    const section={id,index:i+1,blocks,settings:{...defaults(schema.settings),...item.settings}};
    const tag=schema.tag||'div';
    return '<'+tag+' id="shopify-section-'+id+'" class="shopify-section '+(schema.class||'')+
      (t.type?' shopify-section-group-'+t.type+'-group':'')+'">'+render(source,{section})+'</'+tag+'>';
  }).join('\n');
}
export function html(name) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<style>@font-face{font-family:Assistant;src:url(/type.woff2);font-weight:200 800}</style>'+styles+
    '<style>'+asset('base.css')+'</style><script defer src="/global.js"></script></head>'+
    shell.replace('HEADER',()=>group(header)).replace('CONTENT',()=>group(pages[name]))+'</body></html>';
}
export const files=new Map([['/global.js',['text/javascript',asset('global.js')]],
  ['/type.woff2',['font/woff2',fs.readFileSync(lib.resolve('@fontsource-variable/assistant/files/assistant-latin-wght-normal.woff2'))]]]);
for(const name of Object.keys(pages)) files.set('/'+name,['text/html; charset=utf-8',html(name)]);
