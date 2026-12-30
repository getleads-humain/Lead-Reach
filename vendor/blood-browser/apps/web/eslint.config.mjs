import { defineConfig, globalIgnores } from 'eslint/config';
import next from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...next,
  {
    rules: {
      // Links between the landing page and the docs load a new page on purpose: the landing page has no
      // framework script to navigate with. Pictures are small local SVGs.
      '@next/next/no-html-link-for-pages': 'off',
      '@next/next/no-img-element': 'off',
    },
  },
  globalIgnores(['.next/**', 'out/**', 'next-env.d.ts', '.source/**', 'design/**', 'examples/**']),
]);
