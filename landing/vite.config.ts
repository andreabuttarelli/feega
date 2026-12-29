import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sveltekit } from '@sveltejs/kit/vite';
import { build } from 'esbuild';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const CHANGELOG_MODULE = 'virtual:changelog-entries';
const BOARD_RENDER_MODULE = 'virtual:board-render';
const CHANGELOG_DIR = resolve(import.meta.dirname, '../src/lib/content/changelog');
const PACKAGES_DIR = resolve(import.meta.dirname, '../packages');
const INSPECT_WEBVIEW_DIR = resolve(import.meta.dirname, '../inspect/src');
const DESKTOP_FONTS_DIR = resolve(import.meta.dirname, '../desktop/src/renderer/fonts');
const WEBVIEW_HOST = resolve(import.meta.dirname, '../inspect/src/webview/host.ts');
const LANDING_HOST = resolve(import.meta.dirname, 'src/lib/site/home-v3/real/host.ts');
const ENTRY_FILE = /^2.*\.ts$/;
const TEST_FILE = /\.test\.ts$/;
const OG_IMAGE_FILE = resolve(import.meta.dirname, 'static/og.png');
const VERSION_LENGTH = 8;

const ogImageVersion = () => createHash('sha256').update(readFileSync(OG_IMAGE_FILE)).digest('hex').slice(0, VERSION_LENGTH);

function entryFiles(): string[] {
  return readdirSync(CHANGELOG_DIR)
    .filter((name) => ENTRY_FILE.test(name) && !TEST_FILE.test(name))
    .sort((a, b) => b.localeCompare(a))
    .map((name) => resolve(CHANGELOG_DIR, name));
}

function changelogEntries(): Plugin {
  const resolvedId = `\0${CHANGELOG_MODULE}`;
  return {
    name: 'changelog-entries',
    resolveId: (id) => (id === CHANGELOG_MODULE ? resolvedId : null),
    async load(id) {
      if (id !== resolvedId) {
        return null;
      }

      const files = entryFiles();
      const imports = files.map((file, i) => `import e${i} from ${JSON.stringify(file)};`);
      const contents = `${imports.join('\n')}\nexport default [${files.map((_, i) => `e${i}`).join(',')}];`;
      const out = await build({
        stdin: { contents, resolveDir: CHANGELOG_DIR, loader: 'ts' },
        tsconfigRaw: {},
        bundle: true,
        format: 'esm',
        write: false
      });
      files.forEach((file) => this.addWatchFile(file));
      return out.outputFiles[0].text;
    }
  };
}

function landingHost(): Plugin {
  return {
    name: 'landing-host',
    enforce: 'pre',
    async resolveId(id, importer, options) {
      if (!importer || !id.endsWith('/host') || !importer.startsWith(INSPECT_WEBVIEW_DIR)) {
        return null;
      }

      const resolved = await this.resolve(id, importer, { ...options, skipSelf: true });

      return resolved?.id.replace(/\?.*$/, '') === WEBVIEW_HOST ? LANDING_HOST : null;
    }
  };
}

function noBoardRender(): Plugin {
  const resolvedId = `\0${BOARD_RENDER_MODULE}`;

  return {
    name: 'no-board-render',
    resolveId: (id) => (id === BOARD_RENDER_MODULE ? resolvedId : null),
    load: (id) => (id === resolvedId ? "export default '';" : null)
  };
}

const LATEST_EXTENSION_URL = 'https://open-vsx.org/api/AndreaButtarelli/feega/latest';
const FALLBACK_VERSION = '0.2.4';

async function latestVersion(): Promise<string> {
  try {
    const res = await fetch(LATEST_EXTENSION_URL, { signal: AbortSignal.timeout(5000) });
    const body = (await res.json()) as { version?: string };
    return body.version ?? FALLBACK_VERSION;
  } catch {
    return FALLBACK_VERSION;
  }
}

export default defineConfig(async () => ({
  define: { __FEEGA_VERSION__: JSON.stringify(await latestVersion()), __OG_IMAGE_VERSION__: JSON.stringify(ogImageVersion()) },
  esbuild: { tsconfigRaw: '{}' },
  plugins: [landingHost(), sveltekit(), changelogEntries(), noBoardRender()],
  resolve: {
    alias: [
      { find: /^@feega\/([^/]+)\/(.+\.(?:svelte|css))$/, replacement: `${PACKAGES_DIR}/$1/src/$2` },
      { find: /^@feega\/([^/]+)\/(.+)$/, replacement: `${PACKAGES_DIR}/$1/src/$2.ts` }
    ],
    dedupe: ['svelte', '@lucide/svelte', 'bits-ui', 'highlight.js', 'simple-icons', 'uqr']
  },
  server: { fs: { allow: [CHANGELOG_DIR, PACKAGES_DIR, INSPECT_WEBVIEW_DIR, DESKTOP_FONTS_DIR] } },
  test: { exclude: ['e2e/**', 'node_modules/**'], css: { include: [/packages\/library\/.+\.css/] } }
}));
