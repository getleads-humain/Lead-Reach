// WHATWG Quirks Mode §§3–4 and legacy HTML presentational hints.
// Each source is measured both without a doctype and with the HTML doctype.
// No resources are fetched. The images have CSS dimensions.
export function quirksCases(cases) {
  const img = '<img style="width:28px;height:13px" alt="">';
  const small = '<span style="font:12px/16px Arial">Sample</span>';
  const cell = (body,attrs='',table='') => `<table ${table}><tr><td ${attrs}>${body}</td></tr></table>`;
  const block = (style,body='') => `<div style="${style}">${body}</div>`;
  const tall = 'font:24px/48px Arial';
  const half = block('height:50%');
  const docs = [
    ['line-cell',cell(small,`style="${tall}"`)],
    ['line-list',`<ul style="${tall}"><li>${small}</li><li>x</li></ul>`],
    ['line-nested',block(tall,`<b> ${small} </b>`)],
    ['line-padding',block(tall,`<b style="padding-left:2px">${small}</b>`)],
    ['line-border',block(tall,`<b style="border-top:3px solid">${small}</b>`)],
    ['line-break',block(tall,`<br>${small}<br>`)],
    ['image-alone',block(tall,img)],
    ['image-link',block(tall,`<a> ${img} </a>`)],
    ['image-table',cell(img,`style="${tall}"`)],
    ['image-list',`<ol style="${tall}"><li>${img}</li><li>${img}</li></ol>`],
    ['image-text',block(tall,img+' text')],
    ['image-min',cell(img+img,'','style="width:30px"')],
    ['viewport-empty',''],
    ['viewport-short',block('height:25px')],
    ['viewport-tall',block('height:730px')],
    ['root-margins',half,'html{margin:12px 0 24px;padding:4px;border:2px solid}'],
    ['root-fixed',half,'html{height:320px}'],
    ['body-fixed',half,'body{height:240px}'],
    ['body-padding',half,'body{margin:9px 0 17px;border:2px solid;padding:7px}'],
    ['body-bfc',half,'body{overflow:auto;display:flow-root}'],
    ['percent-viewport',block('padding:6px',block('margin:3px',half))],
    ['percent-fixed',block('height:180px',block('padding:8px',half))],
    ['percent-float',block('height:180px',block('float:left;width:90px',half))],
    ['percent-absolute',block('position:absolute;width:60px',half)],
    ['percent-table',cell(half,'style="height:100px;padding:6px;border:2px solid"')],
    ['margin-first','<p>First</p><p>Second</p>'],
    ['margin-nested','<div><div><h2>First</h2></div></div>'],
    ['margin-custom','<p>First</p>','p{margin:32px 0 18px}'],
    ['margin-cell',cell('<p>Only</p>')],
    ['margin-list',cell('<ul><li>one<li>two</ul>')],
    ['collapse-empty',block('margin:20px 0 30px')+block('height:20px;margin-top:12px')],
    ['collapse-table','<table style="border:4px solid;width:90px;height:55px"></table>'],
    ['table-font',cell('One line'),'body{font:italic bold 26px/40px Arial}'],
    ['table-author',cell('One line'),'body{font:22px/46px Arial}table{font:18px/21px Arial}'],
    ['table-nowrap',cell('one two three','nowrap style="width:55px"')],
    ['unit-inline',block('width:81;height:22;padding:3 4;margin-left:12')],
    ['unit-sheet','<section></section>','section{position:relative;left:8;width:120;height:28;padding:4;border-style:solid;border-width:2}'],
    ['unit-negative',block('position:relative;top:-3;left:5;width:-4;height:17')],
    ['class-case','<div class="News"></div>','.news{height:32px;width:123px}'],
    ['id-case','<div id="Mixed" class="A B C D E"></div>','#mixed.e{height:23px;width:101px}'],
  ];
  for (const [group,doctype] of [['quirks',''],['standards','<!doctype html>']]) {
    for (const [name,body,css=''] of docs) {
      cases.push({group,id:group+'-'+name,html:doctype+`<html><head><style>body{font-family:Arial}${css}</style></head><body>${body}</body></html>`});
    }
  }

  // Compare missing, empty and undecodable sources separately. In
  // particular, percentage dimensions distinguish copying a CSS length
  // from introducing a 1:1 aspect ratio.
  const sizes = ['', 'width:80px', 'height:40px', 'width:80px;height:40px'];
  const styles = [...sizes, ...sizes.map(s=>'display:block;'+s),
    'width:0','height:0','width:50%','height:50%','width:40px;aspect-ratio:2',
    'width:40px;max-height:24px','width:80px;object-fit:contain','height:40px;aspect-ratio:auto 2'];
  for (const [mode,doctype] of [['quirks',''],['standards','<!doctype html>']]) {
    const group = 'broken-'+mode;
    let n=0;
    for (const alt of ['', 'alt=""','alt="Img"']) {
      for (const src of ['', 'src=""', 'src="data:image/png;base64,IA=="']) {
        for (const style of styles) {
          const html = doctype+`<html><style>body{font:16px/20px Arial}</style><body><div><img ${alt} ${src} style="${style}"></div></body></html>`;
          cases.push({group,id:group+'-'+(++n),html});
        }
      }
    }
  }
}
