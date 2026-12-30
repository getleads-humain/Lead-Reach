import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

// The build runs in apps/web; the browser's own documents and results are two levels up.
const root = path.join(process.cwd(), '../..');
const docsDir = path.join(process.cwd(), 'content/docs');

export interface Item { name: string; text: string }

/** The two lists in docs/SUPPORT.md. A list that goes missing fails the build instead of the page. */
export function support(): { works: Item[]; missing: Item[] } {
  const text = readFileSync(path.join(root, 'docs/SUPPORT.md'), 'utf8');
  const list = (title: string): Item[] => {
    const part = text.split(/^## /m).find((s) => s.startsWith(title + '\n'));
    const items = [...(part ?? '').matchAll(/^- \*\*(.+?)\.\*\* (.+)$/gm)].map((m) => ({ name: m[1], text: m[2] }));
    if (!items.length) throw new Error(`docs/SUPPORT.md has no list under "${title}"`);
    return items;
  };
  return { works: list('Works'), missing: list('Not yet') };
}

/** The first of these docs pages that exists, or the docs' front page. */
export function docsPage(...slugs: string[]): string {
  const found = slugs.find((s) => ['.mdx', '.md', '/index.mdx', '/index.md'].some((e) => existsSync(path.join(docsDir, s + e))));
  return found ? '/docs/' + found : '/docs';
}
