// After `next build`: puts each page's Markdown beside its HTML, so /docs/page has /docs/page.md, and makes pages/lost.tsx
// the 404 page. (With an app directory too, Next writes its own 404.html, whatever pages/404.tsx says.)
import { cpSync, existsSync, renameSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../out/', import.meta.url));
if (!existsSync(out + 'llms.mdx')) throw new Error('out/llms.mdx is missing: did next build run?');
cpSync(out + 'llms.mdx', out, { recursive: true });
rmSync(out + 'llms.mdx', { recursive: true });
renameSync(out + 'lost.html', out + '404.html');
