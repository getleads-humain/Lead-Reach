import { readFileSync } from 'node:fs';
import { examples } from '@/lib/examples';
import { highlight } from '@/lib/highlight';

/** The docs' front page opens with something to run: the command-line example that tests/samples.mjs has passed. */
export async function DocsStart() {
  const first = examples().find((e) => e.id === 'cli');
  if (!first) return null;
  return (
    <div className="docs-start not-prose">
      <figure className="shiki"><div dangerouslySetInnerHTML={{ __html: await highlight(first.code, first.lang, 'window') }} /></figure>
      <div className="drop" aria-hidden="true" dangerouslySetInnerHTML={{ __html: readFileSync('public/art/drop.svg', 'utf8') }} />
    </div>
  );
}
