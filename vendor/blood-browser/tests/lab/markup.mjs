/** Return markup with comments and script elements replaced by one space each.
 * This is intentionally a small scanner rather than an HTML parser: fixture files can
 * be incomplete, but quoted attributes still need to keep a `>` inside their tag. */
const tagEnd = (html, at) => {
  let quote = '';
  for (; at < html.length; at++) {
    const c = html[at];
    if (quote) { if (c === quote) quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '>') return at;
  }
  return -1;
};

const startsScript = (html, at) => {
  if (html.slice(at + 1, at + 7).toLowerCase() !== 'script') return false;
  const c = html[at + 7];
  return c === undefined || /[\t\n\f\r />]/.test(c);
};

const endsScript = (html, at) => {
  if (html[at] !== '<' || html[at + 1] !== '/') return false;
  if (html.slice(at + 2, at + 8).toLowerCase() !== 'script') return false;
  const c = html[at + 8];
  return c === undefined || /[\t\n\f\r />]/.test(c);
};

export const inertMarkup = (html) => {
  let out = '', at = 0;
  while (at < html.length) {
    if (html.startsWith('<!--', at)) {
      const end = html.indexOf('-->', at + 4);
      out += ' ';
      at = end < 0 ? html.length : end + 3;
    } else if (html[at] === '<' && startsScript(html, at)) {
      const openEnd = tagEnd(html, at + 7);
      if (openEnd < 0) return out + html.slice(at);
      let close = -1;
      for (let i = openEnd + 1; i < html.length; i++) {
        if (html[i] === '<' && endsScript(html, i)) { close = i; break; }
      }
      if (close < 0) return out + html.slice(at);
      const closeEnd = tagEnd(html, close + 8);
      if (closeEnd < 0) return out + html.slice(at);
      out += ' ';
      at = closeEnd + 1;
    } else if (html[at] === '<' && /[a-zA-Z!/?]/.test(html[at + 1] ?? '')) {
      const end = tagEnd(html, at + 1);
      if (end < 0) return out + html.slice(at);
      out += html.slice(at, end + 1);
      at = end + 1;
    } else out += html[at++];
  }
  return out;
};
