// Random lines of text: inline elements, pictures, controls, floats and breaks in a narrow block. Same interface as gen.mjs.
import { rng } from './gen.mjs';
const pick = (r, a) => a[Math.floor(r() * a.length)];
const BLOCK = { width: ['80px', '120px', '200px', 'auto', 'min-content', 'max-content', 'fit-content'], 'text-align': ['center', 'right', 'justify', 'end', 'left'], 'line-height': ['1', '1.5', '20px', 'normal', '0', '30px'], 'font-size': ['12px', '20px', '15px'], 'white-space': ['nowrap', 'pre', 'pre-wrap', 'pre-line', 'break-spaces'], 'text-indent': ['20px', '-10px', '10%'], 'letter-spacing': ['1px', '-0.5px'], 'word-spacing': ['5px'], direction: ['rtl'], 'word-break': ['break-all', 'keep-all', 'break-word'], 'overflow-wrap': ['anywhere', 'break-word'], display: ['inline-block', 'flow-root', 'flex', 'grid', 'inline-flex', 'table', 'block'], 'text-wrap': ['balance', 'nowrap'], padding: ['5px'], 'font-family': ['serif', 'monospace'], 'text-transform': ['uppercase', 'capitalize'], 'font-weight': ['bold'], 'font-style': ['italic'], '-webkit-line-clamp': ['2'], overflow: ['hidden'] };
const INLINE = { padding: ['0 5px', '5px', '2px 10px'], margin: ['0 5px', '0 -5px', '5px', '0 0 0 10px'], border: ['1px solid', '3px solid'], 'vertical-align': ['middle', 'top', 'bottom', 'super', 'sub', 'text-top', 'text-bottom', '5px', '-3px', '50%', 'baseline'], 'font-size': ['12px', '20px', '80%', '1.5em', '10px'], 'line-height': ['1', '1.5', '20px', 'normal', '30px'], display: ['inline-block', 'inline-block', 'inline-flex', 'block', 'inline-grid', 'contents', 'inline-table', 'none'], width: ['20px', '50px', '100%', '50%'], height: ['20px', '10px', '30px'], float: ['left', 'right'], position: ['relative', 'absolute'], top: ['2px', '-2px'], 'white-space': ['nowrap', 'normal'], 'font-family': ['serif', 'monospace'], 'font-weight': ['bold'], 'letter-spacing': ['1px'], 'text-transform': ['uppercase'], overflow: ['hidden'], 'min-width': ['30px'], 'max-width': ['40px'], clear: ['both'], 'text-align': ['center'] };
const LEAF = ['ab cd', 'some longer words here', 'x', 'word ', ' word', 'long-hyphenated-word', 'verylongunbreakableword', 'a b c d e f g', 'gjpq', '', 'none', '1,234.5 (abc)', 'http://a.b/c?d=e&amp;f', 'one<br>two', '<br>', 'a<wbr>b', '&nbsp;', 'x&nbsp;y', 'don’t “quote”', 'a – b', 'ab  cd', '<img class=q width=30 height=20 src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=">', '<img class=q width=10 height=10 style="vertical-align:middle" src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=">', '<input class=q size=4 style="font:10px/12px Arial">', '<button class=q>ok</button>', '<i class=q style="display:inline-block;width:12px;height:12px"></i>', 'שלום עולם', '日本語テキスト', 'soft&shy;hyphen'];
const TAG = ['span', 'span', 'span', 'a', 'b', 'sup', 'sub', 'small', 'em', 'code', 'label', 'big'];
export function make(seed, max = 7) {
  const r = rng(seed + 7e6); let n = 0;
  const node = (depth) => {
    n++; const s = {}, from = depth ? INLINE : BLOCK, keys = Object.keys(from), m = depth ? Math.floor(r() * 3.2) : 1 + Math.floor(r() * 3);
    if (!depth) s.width = pick(r, BLOCK.width);
    for (let i = 0; i < m; i++) { const k = pick(r, keys); s[k] = pick(r, from[k]); }
    const e = { s, kids: [], leaf: 'none', tag: depth ? pick(r, TAG) : 'div' };
    if (depth < 3 && n < max && r() < (depth ? 0.3 : 1)) { const c = 1 + Math.floor(r() * 3); for (let i = 0; i < c && n < max; i++) e.kids.push(node(depth + 1)); }
    if (!e.kids.length || r() < 0.6) e.leaf = pick(r, LEAF); if (r() < 0.4) e.after = pick(r, LEAF);
    return e;
  };
  return node(0);
}
const text = (l) => (!l || l === 'none' || l === 'empty' ? '' : l);
export const html = (e) => `<${e.tag} class=q style="${Object.entries(e.s).map(([k, v]) => k + ':' + v).join(';')}">${text(e.leaf)}${e.kids.map(html).join('')}${text(e.after)}</${e.tag}>`;
export { page, READ } from './gen.mjs';
