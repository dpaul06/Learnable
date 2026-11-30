// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import svelte from '@astrojs/svelte';
import sitemap from '@astrojs/sitemap';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeMathNoBreak from './src/lib/rehypeMathNoBreak.mjs';
import rehypeBaseLinks from './src/lib/rehypeBaseLinks.mjs';
import { unified } from '@astrojs/markdown-remark';
import { SITE } from './src/site.config.mjs';

// Sub-path the site is served from: "/" normally, "/Learnable" on GitHub Pages.
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  site: SITE.url,
  base,
  integrations: [
    mdx(),
    svelte(),
    // Pages marked noindex (personal progress, the search box) stay out of the sitemap too.
    sitemap({ filter: (page) => !/\/(progress|search)\/$/.test(new URL(page).pathname) }),
  ],
  markdown: {
    // The classic remark/rehype pipeline, needed for the math plugins.
    processor: unified({
      remarkPlugins: [remarkMath],
      // `output: 'htmlAndMathml'` keeps MathML for screen readers.
      rehypePlugins: [[rehypeKatex, { output: 'htmlAndMathml', strict: false }], rehypeMathNoBreak, [rehypeBaseLinks, { base }]],
    }),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      wrap: false,
    },
  },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
});
