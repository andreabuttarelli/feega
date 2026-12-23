import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { designSystem, extrasFile, messyFile } from './fixtures';
import { Styling } from './emit-style';
import { Framework, planImport, type ImportRequest } from './import-plan';
import { Proposal } from './match';
import { imageNodesOf } from './images';
import { previewOf } from './preview';
import { readFigmaFile } from './read';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRATCH = join(HERE, '..', '.render-preview');

const request = (overrides: Partial<ImportRequest> = {}): ImportRequest => ({ file: designSystem(), tokens: [], existing: [], links: {}, framework: Framework.React, styling: Styling.ScopedCss, directory: 'src', ...overrides });

const fileOf = (plan: ReturnType<typeof planImport>, suffix: string) => plan.files.find((file) => file.path.endsWith(suffix))?.content;

describe('skipping a component', () => {
  it('emits nothing for it, links nothing, and keeps the others', () => {
    const plan = planImport(request({ decisions: { '4:1': Proposal.Skip } }));

    expect(fileOf(plan, 'Card.tsx')).toBeUndefined();
    expect(fileOf(plan, 'Button.tsx')).toBeDefined();
    expect(plan.links['4:1']).toBeUndefined();
  });

  it('an instance of a skipped component is left out of its parent', () => {
    const plan = planImport(request({ decisions: { '1:1': Proposal.Skip } }));

    expect(fileOf(plan, 'Card.tsx')).not.toContain('Button');
  });
});

describe('image fills', () => {
  const images = { a1b2c3d4: '/figma/a1b2c3d4.png' };

  it('lists each image with the layer that uses it', () => {
    expect(imageNodesOf(extrasFile())).toEqual([{ ref: 'a1b2c3d4', layer: 'Banner' }]);
  });

  it('a downloaded image becomes a background under the gradient, with no warning', () => {
    const plan = planImport(request({ file: extrasFile(), images }));

    expect(fileOf(plan, 'banner.css')).toContain('background-image: linear-gradient(90deg, #1c4fd9 0%, #fa7317 100%), url("/figma/a1b2c3d4.png");');
    expect(plan.warnings.join('\n')).not.toContain('image fill');
  });

  it('an image that was not downloaded is named in the warnings', () => {
    const plan = planImport(request({ file: extrasFile() }));

    expect(plan.warnings.join('\n')).toContain('Banner: "Banner" has an image fill, not imported');
    expect(fileOf(plan, 'banner.css')).not.toContain('url(');
  });

  it('a hostile reference never reaches the stylesheet', () => {
    const file = extrasFile();
    const banner = file.document.children![0]!.children!.find((node) => node.name === 'Banner')!;
    const hostile = '");}</style><script>';
    banner.fills = [{ type: 'IMAGE', imageRef: hostile }];

    expect(fileOf(planImport(request({ file, images: { [hostile]: '/figma/x.png' } })), 'banner.css') ?? '').not.toContain('script');
  });
});

describe('the preview shows what the emitted code renders', () => {
  async function render(name: string, props: string): Promise<string> {
    mkdirSync(SCRATCH, { recursive: true });
    const dir = mkdtempSync(join(SCRATCH, 'preview-'));
    try {
      for (const { path, content } of planImport(request({ directory: '.' })).files) {
        writeFileSync(join(dir, path.replace(/^\.\//, '')), content);
      }
      const entry = join(dir, 'entry.tsx');
      writeFileSync(entry, `import { renderToStaticMarkup } from 'react-dom/server';\nimport { ${name} } from './${name}';\nexport default renderToStaticMarkup(<${name} ${props} />);\n`);
      const out = join(dir, 'entry.mjs');
      await build({ entryPoints: [entry], outfile: out, bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.css': 'empty' }, logLevel: 'silent', absWorkingDir: join(HERE, '..') });

      return (await import(pathToFileURL(out).href)).default as string;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const components = readFigmaFile(designSystem()).components;
  const named = (name: string) => components.find((component) => component.name === name)!;

  it('Button renders the same markup in every variant', async () => {
    const preview = previewOf(named('Button'), components, []);

    expect(preview.variants.map((variant) => variant.html)).toEqual([await render('Button', 'variant="primary"'), await render('Button', 'variant="secondary"')]);
    expect(preview.variants.map((variant) => variant.label)).toEqual(['primary', 'secondary']);
  });

  it('Card renders the same markup with its nested Button and Icon', async () => {
    expect(previewOf(named('Card'), components, []).variants[0]!.html).toBe(await render('Card', ''));
  });

  it('carries the emitted stylesheets of every component it shows', () => {
    const { css } = previewOf(named('Card'), components, []);

    expect(css).toContain('.card {');
    expect(css).toContain('.button[data-variant="secondary"]');
  });

  it('a messy component with unreadable axes still renders every combination', () => {
    const messy = readFigmaFile(messyFile()).components;
    const toggle = messy.find((component) => component.name === 'Toggle')!;

    expect(previewOf(toggle, messy, []).variants.length).toBeGreaterThan(5);
  });
});
