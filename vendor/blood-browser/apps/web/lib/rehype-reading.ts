import type { Element, ElementContent, Root, RootContent } from 'hast';

const text = (n: ElementContent | RootContent): string => (n.type === 'text' ? n.value : 'children' in n ? n.children.map(text).join('') : '');
const elements = (n: Root | Element, tag: string): Element[] =>
  n.children.flatMap((c) => (c.type !== 'element' ? [] : c.tagName === tag ? [c] : elements(c, tag)));

/** Words with a hyphen stay whole: browsers break lines after one, which would cut `--no-llm` in two. */
export function keepWhole(n: Element) {
  n.children = n.children.flatMap((c): ElementContent[] => {
    if (c.type === 'element') { keepWhole(c); return [c]; }
    if (c.type !== 'text' || !/\S-\S|--\S/.test(c.value)) return [c];
    return c.value.split(/(\s+)/).filter(Boolean).map((w): ElementContent => (/\S-\S|--\S/.test(w) && w.length <= 26
      ? { type: 'element', tagName: 'span', properties: { className: ['whole'] }, children: [{ type: 'text', value: w }] } : { type: 'text', value: w }));
  });
}

/** Every cell carries its column's heading, so a phone can show a wide table as one labelled block per row. */
export function rehypeReading() {
  return (tree: Root) => {
    for (const table of elements(tree, 'table')) {
      const names = elements(table, 'th').map((h) => text(h).trim());
      table.properties['data-cols'] = names.length;
      for (const row of elements(table, 'tr')) elements(row, 'td').forEach((cell, i) => { cell.properties['data-label'] = names[i]; });
    }
  };
}
