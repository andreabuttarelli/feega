import { KEEP_TEXT_FILE, KEEP_TEXT_SCRIPT } from './keep-text';
import type { Files } from './ports';

export const ASTRO_VERSION = '5.9.3';
export const WORK_DIR = '.feega-import';

const slugOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'figma-site';

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

export function projectFiles(name: string, sourceUrl: string): Files {
  return {
    'package.json': json({
      name: slugOf(name),
      private: true,
      type: 'module',
      scripts: { dev: 'astro dev', build: 'astro build', preview: 'astro preview' },
      dependencies: { astro: ASTRO_VERSION }
    }),
    'astro.config.mjs': "import { defineConfig } from 'astro/config';\n\nexport default defineConfig({ build: { format: 'file' }, compressHTML: false });\n",
    'README.md': `# ${name}\n\nImported from Figma Sites (${sourceUrl}) with \`npx feega import\`. Run \`npm install\`, then \`npm run dev\`.\n`,
    '.gitignore': `node_modules\ndist\n.astro\n${WORK_DIR}\n`,
    [KEEP_TEXT_FILE]: KEEP_TEXT_SCRIPT
  };
}

export const folderNameOf = (url: string): string => slugOf(new URL(url).hostname.split('.')[0]);
