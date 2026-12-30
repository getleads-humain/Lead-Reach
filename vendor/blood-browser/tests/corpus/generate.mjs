#!/usr/bin/env node
// Writes the generated pages to $BB_LAB/corpus/gen and lists them in index.json. Runs in a second or two.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import css from './gen/css.mjs';
import web from './gen/web.mjs';
import sites from './gen/sites.mjs';
import { at, mkdir, sha, writeJson, readJson } from '../lab/util.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** What the pages depend on: the templates and the shared assets. */
export function sourceHash() {
  const h = crypto.createHash('sha256');
  for (const d of ['gen', 'assets']) for (const f of fs.readdirSync(path.join(HERE, d)).sort()) { h.update(f); h.update(fs.readFileSync(path.join(HERE, d, f))); }
  h.update(fs.readFileSync(path.join(HERE, 'generate.mjs')));
  return h.digest('hex').slice(0, 24);
}
export function generate({ force = false } = {}) {
  const out = at('corpus/gen'), src = sourceHash(), old = readJson(path.join(out, 'index.json'), null);
  if (!force && old?.source === src) return old;
  fs.rmSync(out, { recursive: true, force: true });
  const seen = new Map(), pages = [], assets = sha(fs.readdirSync(path.join(HERE, 'assets')).sort().map((f) => f + sha(fs.readFileSync(path.join(HERE, 'assets', f)))).join()).slice(0, 12);
  for (const make of [css, web, sites]) for (const p of make()) {
    const n = (seen.get(p.id) || 0) + 1; seen.set(p.id, n); if (n > 1) p.id += `-${n}`;
    const f = path.join(out, `${p.id}.html`); mkdir(path.dirname(f)); fs.writeFileSync(f, p.html);
    pages.push({ id: `gen/${p.id}`, category: p.category, path: `/gen/${p.id}.html`, hash: sha(Buffer.concat([Buffer.from(p.html), Buffer.from(String(p.html).includes('/_assets/') ? assets : '')])).slice(0, 24), width: p.width, height: p.height, shot: p.shot, ...(p.wait && { wait: p.wait }), ...(p.dark && { dark: true }) });
  }
  const index = { source: src, pages };
  writeJson(path.join(out, 'index.json'), index);
  return index;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { pages } = generate({ force: process.argv.includes('--force') }), c = {};
  for (const p of pages) c[p.category] = (c[p.category] || 0) + 1;
  console.log(`${pages.length} pages in ${at('corpus/gen')}`); console.log(Object.entries(c).map(([k, v]) => `  ${k} ${v}`).join('\n'));
}
