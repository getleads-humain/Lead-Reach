// Random small layouts from CSS that real pages use. Deterministic by seed.
export function rng(s) { let x = (s * 2654435761) >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length)];
const LEN = ['0', '10px', '20px', '40px', '60px', '100px', '150px', '50%', '100%', '30%', 'auto', '3em', 'calc(100% - 20px)', '10vw'], LEN2 = [...LEN, 'min-content', 'max-content', 'fit-content'];
const DISPLAY = ['block', 'block', 'flex', 'flex', 'flex', 'grid', 'grid', 'inline-block', 'inline-flex', 'inline', 'table', 'table-cell', 'flow-root', 'contents', 'inline-grid', 'none'];
const P = {
  width: LEN2, height: LEN2, 'min-width': ['0', '20px', '50%', '100%', 'auto', 'max-content', 'min-content'], 'min-height': ['0', '20px', '60px', '50%', '100%', 'auto'], 'max-width': ['none', '40px', '80px', '50%', '100%', 'max-content'], 'max-height': ['none', '30px', '50%', '100%'],
  margin: ['0', '10px', '0 auto', 'auto', '-5px', '5px 10px', '0 0 10px', '10%'], padding: ['0', '5px', '10px', '5px 10px', '10%', '0 0 50%'], border: ['0', '1px solid', '5px solid'], 'box-sizing': ['border-box', 'border-box', 'content-box'],
  position: ['static', 'relative', 'relative', 'absolute', 'absolute', 'sticky'], top: ['0', '10px', '50%', 'auto'], left: ['0', '10px', '50%', 'auto'], right: ['0', '10px', 'auto'], bottom: ['0', '10px', 'auto'], inset: ['0', '10px', 'auto 0 0', '0 auto auto 0'],
  float: ['left', 'right', 'none'], clear: ['both', 'left'], overflow: ['hidden', 'auto', 'clip', 'visible'], 'aspect-ratio': ['1', '16/9', '2', 'auto'],
  flex: ['1', '1', 'none', '0 0 auto', '1 1 0', '1 1 auto', '0 0 50%', '1 1 100%', '2'], 'flex-basis': ['0', '50%', 'auto', '40px', '100%', 'content', 'max-content'], 'flex-grow': ['1', '0', '2'], 'flex-shrink': ['0', '1', '0'], 'align-self': ['center', 'flex-end', 'stretch', 'baseline', 'start'], order: ['1', '-1'],
  'justify-self': ['center', 'end', 'stretch', 'start'], 'grid-column': ['span 2', '1 / -1', '2', '1 / 3'], 'grid-row': ['span 2', '2', '1 / -1', '1'], 'line-height': ['1', '1.5', '20px'], 'font-size': ['12px', '20px'], 'white-space': ['nowrap'], 'text-align': ['center', 'right'], 'vertical-align': ['top', 'middle', 'bottom'],
  'container-type': ['inline-size'], contain: ['size', 'layout', 'content'], transform: ['translateX(-50%)', 'translate(10px,10px)'],
};
const BOXY = { flex: { 'flex-direction': ['column', 'column', 'row', 'row-reverse', 'column-reverse'], 'flex-wrap': ['wrap', 'nowrap'], 'align-items': ['center', 'flex-start', 'flex-end', 'stretch', 'baseline'], 'justify-content': ['center', 'space-between', 'flex-end', 'space-around'], gap: ['5px', '10px', '10%', '5px 10px'], 'align-content': ['center', 'flex-start', 'space-between', 'stretch'] },
  grid: { 'grid-template-columns': ['1fr 1fr', '1fr 2fr', 'repeat(3,1fr)', 'auto 1fr', '50px 1fr', 'repeat(auto-fit,minmax(40px,1fr))', 'repeat(auto-fill,minmax(50px,1fr))', 'minmax(0,1fr) auto', 'min-content 1fr', 'max-content auto', '30% 70%', 'fit-content(60px) 1fr'], 'grid-template-rows': ['auto 1fr', '1fr', '0fr', '1fr 1fr', '40px auto', 'auto 1fr auto', 'minmax(0,1fr)'], 'align-items': ['center', 'start', 'end', 'stretch', 'baseline'], 'justify-items': ['center', 'start', 'end', 'stretch'], gap: ['5px', '10px', '5px 10px'], 'grid-auto-flow': ['column', 'dense', 'row'], 'place-items': ['center'], 'justify-content': ['center', 'space-between', 'start'], 'align-content': ['center', 'start', 'space-between', 'stretch'], 'grid-auto-rows': ['1fr', 'minmax(20px,auto)', '30px'], 'grid-auto-columns': ['1fr', '40px'] },
  table: { 'border-collapse': ['collapse', 'separate'], 'table-layout': ['fixed'], 'border-spacing': ['0', '5px'] } };
const LEAF = ['text', 'text', 'long', 'img', 'empty', 'empty', 'button', 'input', 'none', 'two'];
export function make(seed, max = 7) {
  const r = rng(seed); let n = 0;
  const node = (depth, parent) => {
    n++; const s = {}, d = depth === 0 ? pick(r, ['flex', 'grid', 'block', 'flex', 'grid', 'table', 'inline-block', 'flow-root']) : r() < 0.55 ? pick(r, DISPLAY) : null; if (d) s.display = d;
    const fam = /flex/.test(d) ? BOXY.flex : /grid/.test(d) ? BOXY.grid : d === 'table' ? BOXY.table : null;
    if (fam) for (const k in fam) if (r() < 0.3) s[k] = pick(r, fam[k]);
    const keys = Object.keys(P), m = 1 + Math.floor(r() * 4);
    for (let i = 0; i < m; i++) { const k = r() < 0.55 ? pick(r, ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'padding', 'margin', 'flex', 'position']) : pick(r, keys); s[k] = pick(r, P[k]); }
    const e = { s, kids: [], leaf: 'none' };
    if (depth < 3 && n < max && r() < (depth === 0 ? 1 : 0.55)) { const c = 1 + Math.floor(r() * 3); for (let i = 0; i < c && n < max; i++) e.kids.push(node(depth + 1, d)); }
    if (!e.kids.length || r() < 0.15) e.leaf = pick(r, LEAF);
    return e;
  };
  return node(0, null);
}
const LEAFS = { text: 'ab cd', long: 'some longer words here', img: '<img class=q width=30 height=20 src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=">', empty: '<i class=q style="display:block;height:15px"></i>', button: '<button class=q style="font:10px/12px Arial">ok</button>', input: '<input class=q size=4 style="font:10px/12px Arial">', none: '', two: 'ab<br>cd' };
export const html = (e) => `<div class=q style="${Object.entries(e.s).map(([k, v]) => k + ':' + v).join(';')}">${LEAFS[e.leaf]}${e.kids.map(html).join('')}</div>`;
export const page = (cases, show = html) => `<!doctype html><style>body{margin:0;font:16px/18px "Liberation Sans"}.c{position:relative;width:300px;height:200px;overflow:hidden;contain:strict}</style>` + cases.map((c) => `<div class=c>${show(c)}</div>`).join('');
export const READ = `JSON.stringify([...document.querySelectorAll('.c')].map(c=>{const p=c.getBoundingClientRect();return [...c.querySelectorAll('.q')].map(e=>{const r=e.getBoundingClientRect();return [r.x-p.x,r.y-p.y,r.width,r.height].map(v=>Math.round(v*100)/100)})}))`;
