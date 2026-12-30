import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins';
import { defineConfig } from 'fumadocs-mdx/config';
import { keepWhole, rehypeReading } from './lib/rehype-reading';
import { darkCode } from './lib/theme';

export default defineConfig({
  mdxOptions: {
    // Code windows are near-black in both themes.
    rehypeCodeOptions: { themes: { light: darkCode, dark: darkCode }, defaultColor: false,
      transformers: [...(rehypeCodeDefaultOptions.transformers ?? []), { name: 'whole-words', line: (node) => keepWhole(node) }] },
    rehypePlugins: (list) => [...list, rehypeReading],
  },
});
