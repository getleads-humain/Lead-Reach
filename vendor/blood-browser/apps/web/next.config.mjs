import { createMDX } from 'fumadocs-mdx/next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

const withMDX = createMDX();

export default (phase) => withMDX({
  // `next dev` serves /docs/page.md through a rewrite; a build gets real files from scripts/finish.mjs.
  ...(phase === PHASE_DEVELOPMENT_SERVER
    ? { rewrites: async () => [{ source: '/docs/:path*.md', destination: '/llms.mdx/docs/:path*.md' }, { source: '/docs.md', destination: '/llms.mdx/docs.md' }] }
    : { output: 'export' }),
  reactStrictMode: true,
  devIndicators: false,
});
