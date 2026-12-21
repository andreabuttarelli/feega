import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { styleImportsOf, layoutStylesOf } from './layout-styles.ts';

describe('styleImportsOf', () => {
  it('takes the stylesheets a layout imports for their side effect', () => {
    const code = "import '../app.css';\nimport favicon from '@/favicon.svg';\nimport \"@/theme.scss\";\nimport './local.css'";

    expect(styleImportsOf(code, 'src/routes/+layout.svelte')).toEqual(['/src/app.css', '@/theme.scss', '/src/routes/local.css']);
  });

  it('ignores a stylesheet imported as a value and anything that is not a stylesheet', () => {
    expect(styleImportsOf("import styles from './a.module.css';\nimport './polyfill.js';", 'src/routes/+layout.svelte')).toEqual([]);
  });

  it('keeps a package stylesheet as it is', () => {
    expect(styleImportsOf("import 'leaflet/dist/leaflet.css';", 'src/routes/+layout.svelte')).toEqual(['leaflet/dist/leaflet.css']);
  });

  it('is empty for code with no imports', () => {
    expect(styleImportsOf('const a = 1', 'src/app/layout.tsx')).toEqual([]);
  });
});

describe('fontsource imports', () => {
  it('count as styles, since they carry the @font-face', () => {
    expect(styleImportsOf("import '@fontsource/inter';\nimport '@fontsource-variable/inter/wght.css';\nimport { x } from '@fontsource/other';", 'src/main.tsx')).toEqual(['@fontsource/inter', '@fontsource-variable/inter/wght.css']);
  });
});

describe('layoutStylesOf', () => {
  it.each([
    ['React/Vite entry', 'src/main.tsx'],
    ['Vue entry', 'src/main.ts'],
    ['Astro layout', 'src/layouts/Layout.astro'],
    ['Next layout', 'app/layout.tsx']
  ])('reads the stylesheets of the %s', (_name, file) => {
    const root = mkdtempSync(join(tmpdir(), 'feega-styles-'));
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), "import './global.css';");

    expect(layoutStylesOf(root)).toEqual([`/${dirname(file)}/global.css`]);
    rmSync(root, { recursive: true, force: true });
  });
});
