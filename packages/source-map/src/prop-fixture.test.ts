import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { withHints } from './jsdoc-hints.ts';
import { controlsOf } from './component-props.ts';
import { PropKind } from './prop-model.ts';

const FILE = fileURLToPath(new URL('../../../inspect/test/fixtures/react-prop-controls/src/Showcase.tsx', import.meta.url));
const code = readFileSync(FILE, 'utf8');
const controls = withHints(controlsOf(code, 'Showcase.tsx', 'Showcase'), code) ?? [];
const by = (name: string) => controls.find((control) => control.name === name);

describe('the prop controls fixture', () => {
  it.each([
    ['title', PropKind.Text],
    ['description', PropKind.Text],
    ['count', PropKind.Number],
    ['opacity', PropKind.Number],
    ['progress', PropKind.Number],
    ['radius', PropKind.Number],
    ['featured', PropKind.Toggle],
    ['tone', PropKind.Select],
    ['variant', PropKind.Select],
    ['align', PropKind.Select],
    ['accent', PropKind.Color],
    ['cover', PropKind.Image],
    ['href', PropKind.Link],
    ['fontFamily', PropKind.Font],
    ['launch', PropKind.Date],
    ['tags', PropKind.Array],
    ['items', PropKind.Array],
    ['author', PropKind.Object],
    ['children', PropKind.Children],
    ['onSelect', PropKind.Callback]
  ])('reads %s as %s', (name, kind) => {
    expect(by(name)?.kind).toBe(kind);
  });

  it('reads the enum as its values', () => {
    expect(by('align')?.options).toEqual(['left', 'center', 'right']);
  });

  it('reads the ranges and units', () => {
    expect(by('opacity')).toMatchObject({ min: 0, max: 1, step: 0.01 });
    expect(by('progress')).toMatchObject({ min: 0, max: 100, unit: '%' });
    expect(by('radius')).toMatchObject({ min: 8, max: 40, step: 2, unit: 'px' });
  });

  it('reads the item and field shapes', () => {
    expect(by('items')?.item?.fields?.map((field) => field.name)).toEqual(['label', 'qty']);
    expect(by('author')?.fields?.map((field) => field.name)).toEqual(['name', 'email']);
  });

  it('reads defaults, hints and the hidden prop', () => {
    expect(by('count')?.default).toBe(3);
    expect(by('onSelect')).toMatchObject({ label: 'Pick handler' });
    expect(by('debug')).toMatchObject({ hidden: true });
  });
});
