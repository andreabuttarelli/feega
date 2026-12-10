import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { archivedPaths } from './archived-posts.mjs';
import { withLastmod } from './lastmod.mjs';
import { unindexedTagPaths } from './tags.mjs';

const NOT_LISTED = [...archivedPaths(), ...unindexedTagPaths()];

export default defineConfig({
  site: 'https://blog.feega.app',
  trailingSlash: 'always',
  integrations: [mdx(), sitemap({ filter: (page) => !NOT_LISTED.includes(new URL(page).pathname), serialize: withLastmod })],
  markdown: {
    shikiConfig: { theme: 'github-dark' }
  }
});
