// End-to-end regressions for legacy HTML and named grid area layout.
export function regressions(add) {
  // A viewBox provides a ratio, not a preferred width. Compare definite
  // stretch against controls where that cross size cannot transfer.
  for (const [tag,outer] of [['summary','width:max-content'],['a','display:inline-flex'],['button','']]) {
    for (const flow of ['','height:28px','height:28px;align-items:center','height:28px;flex-wrap:wrap','height:28px;flex-direction:column']) {
      for (const icon of ['','margin:4px','max-width:22px','max-height:12px','align-self:center','margin-top:auto']) {
        add('flex-icon', `<${tag} style="display:flex;${outer};${flow}">Text<svg style="${icon}" viewBox="0 0 10 6"></svg></${tag}>`);
      }
    }
  }
  // Area templates can be longer than the track list. A two-row span
  // competes with different non-spanning heights, not two equal ones.
  for (const cols of ['auto','auto 1fr']) {
    for (const rows of ['1fr 1fr','2fr 1fr','1fr 2fr','minmax(0,1fr) minmax(0,1fr)','auto 1fr','1fr auto','auto auto']) {
      for (const height of [90,122,208]) for (const fixed of [false,true]) {
        add('grid-area-span', `<div style="width:420px;display:grid;grid-template-columns:${cols};grid-auto-columns:1fr;grid-template-areas:'side top' 'side end';grid-template-rows:${rows};gap:8px">` +
          `<div style="grid-area:side;${fixed?'height:'+height+'px':''}"><div style="width:77px;height:${height}px"></div></div>` +
          '<div style="grid-area:top"><div style="width:160px;height:37px"></div></div>' +
          '<div style="grid-area:end"><div style="width:90px;height:50px"></div></div></div>');
      }
    }
  }
  // Damage to a resource must not remove the fallback line in a centered
  // dialog. Cover both ordinary block sizing and blockified items.
  for (const container of ['', 'display:flex;align-items:center;flex-direction:column',
                           'display:grid;justify-items:center','display:flex;align-items:center']) {
    for (const display of ['inline','block','inline-block']) {
      for (const size of ['', 'width:110px','height:38px','width:110px;height:38px',
                          'width:50%','max-width:95px;min-height:12px']) {
        add('alt-line', `<div style="width:300px;font:14px/20px Arial;${container}">` +
          `<img alt="ABC" src="data:image/png;base64,IA==" style="display:${display};${size}"></div>`);
      }
    }
  }
  for (const tag of ['span','div']) for (const hidden of ['hidden','hidden=until-found','hidden=Until-Found']) {
    for (const mode of ['', 'display:inline-block','display:inline-flex','display:block','display:inline',
                        'display:inline-block;content-visibility:visible','content-visibility:visible']) {
      add('until-found',`<main>A<${tag} ${hidden} style="${mode}">B</${tag}>C</main>`);
    }
  }
  for (const mode of ['vertical-lr','vertical-rl']) {
    for (const height of ['160px','auto']) for (const align of ['baseline','top','bottom']) {
      for (const margin of ['0','3px 4px 5px 6px']) {
        const rule = `display:inline-block;width:12px;margin:${margin};vertical-align:${align}`;
        add('vertical-atoms', `<section style="writing-mode:${mode};line-height:24px;width:90px;height:${height}">` +
          `<i style="${rule};height:36px"></i><i style="${rule};height:27px"></i></section>`);
      }
    }
    for (const extent of [44,88]) {
      const atom = '<i style="display:inline-block;width:32px;height:40px"></i>';
      add('orthogonal-grid', `<div style="display:inline-grid;grid-template-rows:${extent}px">` +
        `<div style="writing-mode:${mode}">${atom}${atom}</div></div>`);
      add('vertical-insets', `<section style="position:relative;width:${extent}px;height:80px">` +
        `<div style="position:absolute;left:2px;right:6px;writing-mode:${mode}">A</div></section>`);
    }
  }
  // A clearing block must not split an adjoining float off the line.
  for (const before of ['<i style="display:inline-block;width:91px;height:26px"></i>','Hello world','<span>Test</span>']) {
    for (const end of ['<div style="clear:both"></div>','<section style="height:5px"></section>','']) {
      for (const side of ['left','right']) for (const width of [130,260]) {
        add('inline-float', `<style>nav::before{display:table;content:""}</style>
          <nav style="width:${width}px;font:14px/20px Arial">${before} <b style="float:${side};width:64px;height:24px"></b>${end}</nav>`);
      }
    }
  }
  for (const face of ['Arial','Liberation Serif','Liberation Mono','DejaVu Sans']) {
    for (const size of [13,24,43]) for (const prop of ['width','min-width','max-width']) {
      add('ch-size', `<section style="font:${size}px/1.3 ${face};display:inline-block;${prop}:14ch">${prop==='min-width'?'a':'A simple test of short lines in many fonts.'}</section>`);
    }
  }
  // Fractional border widths must be resolved before sizing an inline
  // icon and before shrink-to-fit ancestors sum their contributions.
  for (const size of [11,12,13,14,15,16,17,18,19,20]) {
    for (const w of [.05,.3,.4,.6]) for (const outer of ['float:left','display:inline-block','display:inline-flex']) {
      add('border-icon', `<nav style="${outer};font:${size}px/24px Arial"><span>Choice</span><i style="display:inline-block;border-top:${w}em solid;border-right:${w}em solid transparent;border-left:${w}em solid transparent"></i></nav>`);
    }
  }
  // Intrinsic icon sizing, including shrink-to-fit links in navigation bars.
  const wrappers = [
    '', 'display:flex;align-items:center;height:40px','display:inline-flex;align-items:center',
    'display:inline-block','display:grid;grid-template-columns:24px 1fr','display:flex;align-items:center',
    'display:flex;height:40px','display:inline-grid;place-items:center','display:flex;flex-direction:column;align-items:flex-start'
  ];
  const icons = [
    '','width:1em','height:1em','max-width:24px','max-height:24px','width:100%;height:auto',
    'width:auto;height:100%','width:24px;flex-shrink:0','width:100%;max-width:100%',
    'height:24px;flex:none','width:100%;display:block','width:100%;height:100%'
  ];
  for (const wrapper of wrappers) for (const icon of icons) {
    add('svg-size', `<main style="width:360px"><div style="${wrapper}"><svg viewBox="0 0 24 24" style="${icon}"></svg><span>Menu</span></div></main>`);
  }
  // Responsive navigation, including clipped auto tracks beside fr tracks.
  const bars=['display:flex;align-items:center;', 'display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;', 'display:flex;align-items:center;flex-wrap:wrap;', 'display:flex;align-items:stretch;','display:flex;justify-content:space-between;align-items:center;']
  const menus=['display:flex;min-width:0;align-items:center;overflow:hidden','flex:1;display:flex;align-items:center;min-width:0','display:flex;align-items:center','display:grid;grid-template-columns:auto 1fr','display:flex;align-items:center;gap:12px;flex-wrap:wrap;']
  for(const wrap of bars)for(const menu of menus)for(const w of [225,350,568]){
   add('header', `<style>*{box-sizing:border-box}header{font:14px/1.5 Arial}header{width:${w}px;${wrap}gap:12px;padding:8px}a{display:inline-flex;align-items:center;gap:4px}svg{width:1em;height:1em;flex:none}nav{${menu}}button{font:inherit;background:white;padding:5px;border:1px solid;display:inline-flex;align-items:center}nav a{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}nav a:last-child{font-weight:bold}section{display:flex;gap:8px;align-items:center}</style><header><a><svg viewBox="0 0 16 16"></svg>Pages</a><nav><a>Navigation</a><span>/</span><a>Account settings</a></nav><section><button><svg viewBox="0 0 16 16"></svg></button><button>Actions</button></section></header><main>Page</main>`);
  }
  // A finite growth limit in a nested named area must not collapse to the
  // (zero) lower bound. Exercise both available-space and capped widths.
  for(const max of ['12rem','59.25rem']) {
    add('nested-grid', `<style>
      .outer {display:grid;column-gap:24px;grid-template:auto 1fr / 12.25rem minmax(0,1fr);
        grid-template-areas:'menu pane' 'footer footer'}
      nav {grid-area:menu} section {grid-area:pane} footer {grid-area:footer}
      main {display:grid;grid-template:min-content 1fr / minmax(0,${max}) min-content;
        grid-template-areas:'title rail' 'story rail';column-gap:24px}
      header {grid-area:title} article {grid-area:story} aside {grid-area:rail;width:110px}
      </style><div class="outer"><nav>Links</nav><section><main><header>Title</header>
      <article>Article body</article><aside>Tools</aside></main></section><footer>End</footer></div>`);
  }
  for (const width of [180, 420, '85%']) {
    const table = `<table width="${width}"><tr><td><span>first</span></td></tr></table>`;
    add('legacy', `<center>${table}</center>`);
    add('legacy', `<div align="center">${table}</div>`);
    add('legacy', `<div style="text-align:center">${table}</div>`);
    add('legacy', table.replace('<table ', '<table align="center" '));
    add('legacy', `<center><table width="${width}"><tr><td align="right">${table}</td></tr></table></center>`);
  }
  for(const style of ['list-style:none','list-style:none inside','list-style-type:none']) {
    add('legacy', `<ul style="${style}"><li></li><li><span>First</span></li></ul>`);
  }
  for(const width of [380,600,772]) {
    for(const cols of ['90px minmax(0,1fr) 120px','1fr 3fr 1fr','25% 1fr 15%']) {
      add('areas', `<div style="width:${width}px;display:grid;grid-template-columns:${cols};grid-template-areas:'menu story related' 'menu footer footer';gap:8px">`+
        '<main style="grid-area:story">Article</main><aside style="grid-area:related">Links</aside>'+
        '<nav style="grid-area:menu">Menu</nav><footer style="grid-area:footer">Footer</footer></div>');
    }
  }
}
