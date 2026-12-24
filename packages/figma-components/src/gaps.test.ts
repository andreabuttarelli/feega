import { describe, expect, it } from 'vitest';
import { designSystem, extrasFile } from './fixtures';
import { Styling } from './emit-style';
import { Framework, planImport, type ImportRequest } from './import-plan';
import { parseLinks, serializeLinks } from './links';
import { Fit } from './match';

const existing = [{ name: 'Action', path: '@/ui/Action', named: true, props: [{ key: 'intent', options: ['main', 'quiet'] }, { key: 'text' }] }];

const request = (overrides: Partial<ImportRequest> = {}): ImportRequest => ({ file: extrasFile(), tokens: [], existing, links: {}, framework: Framework.React, styling: Styling.ScopedCss, directory: 'src', ...overrides });

const banner = (plan: ReturnType<typeof planImport>) => plan.files.find((file) => file.path.endsWith('Banner.tsx'))!.content;

describe('gradients and vectors', () => {
  it('a linear gradient fill becomes a CSS gradient', () => {
    const css = planImport(request()).files.find((file) => file.path.endsWith('banner.css'))!.content;

    expect(css).toContain('background-image: linear-gradient(90deg, #1c4fd9 0%, #fa7317 100%);');
  });

  it('a vector becomes an inline svg and an unreadable path is dropped', () => {
    const plan = planImport(request());

    expect(banner(plan)).toContain('<svg width="16" height="16" viewBox="0 0 16 16" overflow="visible" aria-hidden="true">');
    expect(banner(plan)).toContain('<path d="M1 8L6 13L15 3" fill="#ffffff" fillRule="evenodd" />');
    expect(banner(plan)).not.toContain('script');
  });
});

describe('what cannot be read is said', () => {
  it('an image fill is reported, not dropped in silence', () => {
    expect(planImport(request()).warnings.join('\n')).toMatch(/Banner: "Banner" has an image fill, not imported/);
  });
});

describe('linking when property names differ', () => {
  const plan = planImport(request());
  const link = plan.matches.find((match) => match.component.name === 'Action')!;

  it('proposes a mapping and never applies it unasked', () => {
    expect(link.suggestions).toEqual([
      { from: 'type', to: 'intent', values: { primary: 'main', secondary: 'quiet' }, fit: Fit.Proposed },
      { from: 'label', to: 'text', values: undefined, fit: Fit.Proposed },
      { from: 'density', to: null, fit: Fit.Unmapped }
    ]);
    expect(banner(plan)).toContain('<Action type="secondary" label="Start" density="loose" />');
  });

  it('a confirmed mapping renames properties and values, and says what it cannot map', () => {
    const mappings = { '9:1': [{ from: 'type', to: 'intent', values: { primary: 'main', secondary: 'quiet' } }, { from: 'label', to: 'text' }, { from: 'density', to: null }] };
    const confirmed = planImport(request({ mappings }));

    expect(banner(confirmed)).toContain('<Action intent="quiet" text="Start" />');
    expect(confirmed.warnings).toContain('Action: property "density" has no counterpart, not passed');
    expect(parseLinks(serializeLinks(confirmed.links))['9:1']!.mapping).toEqual(mappings['9:1']);
  });

  it('a value without a counterpart is said, not dropped in silence', () => {
    const mappings = { '9:1': [{ from: 'type', to: 'intent', values: { primary: 'main' } }, { from: 'label', to: 'text' }, { from: 'density', to: null }] };

    expect(planImport(request({ mappings })).warnings).toContain('Action: value "secondary" of "type" has no counterpart in "intent", not passed');
  });

  it('a stored mapping with a hostile key is dropped on read', () => {
    const text = JSON.stringify({ version: 1, links: { a: { name: 'Action', path: '@/ui/Action', named: true, mapping: [{ from: 'type', to: 'x" onload="evil()' }] } } });

    expect(parseLinks(text)).toEqual({});
  });
});

describe('Tailwind output compiles with Tailwind 4', () => {
  it('the classes the Button uses produce the rules they name', async () => {
    const { compile } = await import('@tailwindcss/node');
    const plan = planImport({ file: designSystem(), tokens: [], existing: [], links: {}, framework: Framework.React, styling: Styling.Tailwind, directory: '' });
    const source = plan.files.find((file) => file.path.endsWith('Button.tsx'))!.content;
    const classes = [...source.matchAll(/className="([^"]*)"/g)].flatMap((found) => found[1]!.split(' '));
    const compiler = await compile('@tailwind utilities;', { base: process.cwd(), onDependency: () => undefined });
    const css = compiler.build(classes);

    expect(css).toContain('background-color: #1d4ed8');
    expect(css).toContain('hover\\:bg-\\[\\#1e40af\\]');
    expect(css).toContain('group-data-\\[variant\\=secondary\\]');
  });
});
