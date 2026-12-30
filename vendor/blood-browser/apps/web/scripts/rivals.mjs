// The site compares Blood Browser with headless Chromium and Chrome only. Fails if another browser's name is
// anywhere in the built site, apart from the one credit for the public scripts on the benchmarks page.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.argv[2] ?? 'out', credit = /Lightpanda demo repository/g;
const found = [];
const walk = (dir) => { for (const f of readdirSync(dir)) { const p = path.join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (!/\.(png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf)$/.test(f)) {
  const text = readFileSync(p, 'utf8'), all = (text.match(/lightpanda/gi) ?? []).length;
  // The credit and its link may appear once each per copy of the benchmarks page.
  const allowed = /benchmarks|llms-full|api.search/.test(p) ? (text.match(credit) ?? []).length * 2 : 0;
  if (all > allowed) found.push(`${p}: ${all}`);
} } };
walk(root);
if (found.length) { console.error('Lightpanda in the built site:\n' + found.join('\n')); process.exit(1); }
console.log('no other browser named in', root);
