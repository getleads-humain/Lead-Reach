// The list of corpus pages: generated, framework apps and recorded sites, whichever are on this machine.
// Each is {id, category, path, host?, hash, width, height, shot, wait?, dark?}.
import { generate } from './generate.mjs';
import { at, readJson } from '../lab/util.mjs';

/** Every page, or those chosen by `category` (comma-separated prefixes), `only` (substring of the id) and `limit`. */
export function corpus({ category, only, limit, viewport } = {}) {
  let ps = [...generate().pages, ...readJson(at('corpus/apps/index.json'), { pages: [] }).pages, ...readJson(at('corpus/recorded/index.json'), { pages: [] }).pages];
  if (category) { const cs = String(category).split(','); ps = ps.filter((p) => cs.some((c) => p.category === c || p.category.startsWith(c + '-') || p.id.startsWith(c + '/'))); }
  if (only) ps = ps.filter((p) => String(only).split(',').some((o) => p.id.includes(o)));
  if (limit) ps = ps.filter((_, i) => i % Math.ceil(ps.length / +limit) === 0);
  if (viewport) {
    const m = /^([1-9]\d{0,3})x([1-9]\d{0,3})$/.exec(viewport);
    if (!m) throw Error('expected --viewport WIDTHxHEIGHT');
    ps = ps.map(p => ({...p, width:+m[1], height:+m[2], shot:'viewport'}));
  }
  return ps;
}
