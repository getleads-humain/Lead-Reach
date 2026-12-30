import type { Theme } from '@pierre/highlights/core';

const theme = (name: string, appearance: 'light' | 'dark', c: { bg: string; fg: string; quiet: string; key: string; text: string; value: string }): Theme => {
  const say = (color: string, ...names: string[]) => Object.fromEntries(names.map((n) => [n, { color }]));
  return {
    name, appearance,
    style: {
      background: c.bg, 'editor.background': c.bg, 'editor.foreground': c.fg,
      syntax: {
        ...say(c.fg, 'variable', 'function', 'operator', 'punctuation', 'property', 'type', 'constructor', 'embedded', 'tag', 'title'),
        ...say(c.quiet, 'comment', 'comment.doc'),
        ...say(c.key, 'keyword'),
        ...say(c.text, 'string', 'string.escape', 'string.regex', 'link_uri', 'text.literal'),
        ...say(c.value, 'number', 'boolean', 'constant', 'attribute', 'variable.special', 'function.builtin'),
      },
    },
  };
};

/** Code on the white working card, and in every near-black code window. Black, white and steps of blood. */
export const lightCode = theme('blood-light', 'light', { bg: '#ffffff', fg: '#000000', quiet: '#666666', key: '#dc1f3a', text: '#666666', value: '#dc1f3a' });
export const darkCode = theme('blood-dark', 'dark', { bg: '#0c0c0d', fg: '#f4f4f5', quiet: '#999999', key: '#ea7989', text: '#f4bcc4', value: '#ee8f9c' });
