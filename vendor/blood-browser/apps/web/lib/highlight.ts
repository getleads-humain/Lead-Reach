import { codeToTokens } from '@pierre/highlights';
import { darkCode, lightCode } from './theme';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Code as HTML, one element per line, so that a line can wrap on a phone and stay readable. `card` follows
 * the page's theme; `window` is near-black in both.
 */
export function highlight(code: string, lang: string, on: 'card' | 'window'): string {
  const light = on === 'card' ? codeToTokens(code, { lang, theme: lightCode }).tokens : null;
  const dark = codeToTokens(code, { lang, theme: darkCode }).tokens;
  const lines = (light ?? dark).map((line, i) => {
    let at = 0;
    const html = line.map((t, j) => {
      at += t.content.length;
      const color = light ? `color:${t.color};--dark:${dark[i][j]?.color ?? t.color}` : `color:${t.color}`;
      return `<span style="${color}">${escape(t.content)}</span>`;
    }).join('');
    return `<span class="line">${at ? html : ''}\n</span>`;
  }).join('');
  // The shell lexer leaves options in the text's colour. In a command line they're what to look at.
  const text = lang === 'bash' ? lines.replace(/(?<=[\s>])--?[a-z][a-z-]*(?=[\s<])/g, '<span class="flag">$&</span>') : lines;
  return `<pre class="code"><code>${text}</code></pre>`;
}
