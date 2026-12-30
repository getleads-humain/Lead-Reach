// Random plain HTML: headings, lists, tables, form controls and old attributes, with little CSS. Same interface as gen.mjs.
import { rng } from './gen.mjs';
const pick = (r, a) => a[Math.floor(r() * a.length)];
const CSS = { width: ['80px', '50%', '100%', 'auto', '200px'], height: ['30px', '50px', 'auto'], padding: ['0', '5px', '3px 10px'], margin: ['0', '5px', '0 auto', '10px 0'], border: ['0', '1px solid', '2px solid'], 'box-sizing': ['border-box', 'content-box'], 'font-size': ['12px', '20px', '100%'], 'line-height': ['1', '1.5', '20px'], 'text-align': ['center', 'right'], 'vertical-align': ['middle', 'top', 'bottom'], display: ['block', 'inline-block', 'flex', 'inline', 'table'], float: ['left', 'right'], 'border-collapse': ['collapse'], 'border-spacing': ['0', '4px'], 'white-space': ['nowrap'], 'list-style-position': ['inside'], 'max-width': ['100%', '60px'], 'min-width': ['60px'], font: ['inherit'], 'table-layout': ['fixed'], appearance: ['none'], position: ['relative'], background: ['none', '#eee'], 'border-radius': ['3px'] };
const T = ['ab cd', 'some longer words here', 'x', '12', ''], IMG = '<img class=q width=30 height=20 src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=">';
const input = (r) => `<input class=q type=${pick(r, ['text', 'text', 'checkbox', 'radio', 'submit', 'button', 'password', 'number', 'search', 'email', 'range', 'date', 'file', 'color', 'hidden', 'reset', 'time'])}${r() < 0.4 ? pick(r, [' size=5', ' value=abc', ' placeholder="Your name"', ' disabled', ' checked', ' maxlength=3']) : ''}`;
const BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'dl', 'blockquote', 'pre', 'hr', 'table', 'table', 'table', 'fieldset', 'form', 'details', 'center', 'address', 'figure', 'div', 'div', 'section', 'nav'];
const INLINES = ['input', 'input', 'input', 'select', 'textarea', 'button', 'label', 'a', 'b', 'progress', 'meter', 'span', 'small', 'code', 'img', 'font'];
const ATTR = { table: [' border=1', ' cellpadding=0', ' cellspacing=0', ' width=100%', ' width=150', ' align=center', ' cellpadding=5 cellspacing=0 border=0', ' border=0', ' align=right', ' height=100'], td: [' align=center', ' valign=top', ' colspan=2', ' rowspan=2', ' width=50', ' width=50%', ' nowrap', ' height=40', ' align=right', ' valign=bottom'], select: [' multiple', ' size=3', ' disabled'], textarea: [' rows=1', ' cols=10', ' rows=3 cols=5', ' placeholder=a'], div: [' align=center', ' align=right'], p: [' align=center'], hr: [' size=5', ' width=50%', ' noshade', ' align=left width=50'], font: [' size=5', ' size=1', ' size=+2'], ol: [' start=5', ' type=a'], ul: [' type=square'], details: [' open'], button: [' disabled'] };
export function make(seed, max = 8) {
  const r = rng(seed + 9e6); let n = 0;
  const node = (tag, depth) => {
    n++; const s = {}; if (r() < 0.45) { const m = 1 + Math.floor(r() * 2); for (let i = 0; i < m; i++) { const k = pick(r, Object.keys(CSS)); s[k] = pick(r, CSS[k]); } }
    const e = { tag, s, kids: [], leaf: 'none', attr: ATTR[tag] && r() < 0.5 ? pick(r, ATTR[tag]) : '' }, more = () => depth < 5 && n < max;
    const mixed = (k) => { for (let i = 0; i < k && more(); i++) e.kids.push(node(pick(r, r() < 0.6 ? INLINES : BLOCKS), depth + 1)); if (!e.kids.length || r() < 0.4) e.leaf = pick(r, T); };
    if (tag === 'input') e.attr = input(r).slice(14); else if (['img', 'hr', 'progress', 'meter'].includes(tag)) { /* nothing inside */ }
    else if (tag === 'table') { if (r() < 0.2) e.kids.push(node('caption', depth + 1)); const rows = 1 + Math.floor(r() * 2); for (let i = 0; i < rows; i++) e.kids.push(node('tr', depth + 1)); }
    else if (tag === 'tr') { const c = 1 + Math.floor(r() * 3); for (let i = 0; i < c; i++) e.kids.push(node(r() < 0.8 ? 'td' : 'th', depth + 1)); }
    else if (tag === 'ul' || tag === 'ol') { const c = 1 + Math.floor(r() * 2); for (let i = 0; i < c; i++) e.kids.push(node('li', depth + 1)); }
    else if (tag === 'dl') e.kids.push(node('dt', depth + 1), node('dd', depth + 1)); else if (tag === 'details') { e.kids.push(node('summary', depth + 1)); mixed(1); } else if (tag === 'fieldset') { if (r() < 0.8) e.kids.push(node('legend', depth + 1)); mixed(1); }
    else if (tag === 'select') { const c = Math.floor(r() * 3); for (let i = 0; i < c; i++) e.kids.push(node('option', depth + 1)); }
    else if (['option', 'textarea', 'pre', 'button', 'summary', 'legend', 'caption', 'dt', 'a', 'b', 'small', 'code', 'font'].includes(tag)) e.leaf = pick(r, T); else mixed(tag === 'td' || tag === 'div' || tag === 'form' ? 2 : 1);
    return e;
  };
  return node(pick(r, ['div', 'div', 'table', 'form', 'td', 'fieldset', 'ul', 'p', 'center']) === 'table' ? 'table' : pick(r, ['div', 'table', 'form', 'fieldset', 'ul', 'dl', 'details', 'center', 'blockquote']), 0);
}
export const html = (e) => { const st = Object.entries(e.s).map(([k, v]) => k + ':' + v).join(';'), open = `<${e.tag} class=q${e.attr || ''}${st ? ` style="${st}"` : ''}${e.tag === 'img' ? ' width=30 height=20 src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs="' : ''}>`; return ['input', 'img', 'hr'].includes(e.tag) ? open : `${open}${e.leaf === 'none' || e.leaf === 'empty' ? '' : e.leaf}${e.kids.map(html).join('')}</${e.tag}>`; };
export const pageOf = (cases) => `${process.env.QUIRKS ? '' : '<!doctype html>'}<style>body{margin:0;font:16px/18px "Liberation Sans"}.c{position:relative;width:300px;height:250px;overflow:hidden;contain:strict}</style>` + cases.map((c) => `<div class=c>${html(c)}</div>`).join('');
export { page, READ } from './gen.mjs';
