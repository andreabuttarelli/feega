import { describe, expect, it } from 'vitest';
import { MIXED } from '@feega/properties-panel/mixed';
import { ClassFamily, LiveProp } from '@feega/live-edit/live-fields';
import { Scope } from '@feega/live-edit/scoped-rule';
import { ROWS, Section } from './controls';
import { MULTI_ROW_NAMES, MULTI_SECTIONS, askOf, commonOf, multiAsksOf, sharedValue } from './multi-props';

const row = (name: string) => ROWS.find((r) => r.name === name)!;

const styles = (extra: Record<string, string>) => ({ 'font-size': '16px', 'font-weight': '400', color: 'rgb(0, 0, 0)', 'font-family': 'Inter, sans-serif', ...extra });

const pick = (line: number, extra: Record<string, string> = {}) => ({
  source: { file: 'src/A.svelte', line, col: 3 },
  styles: styles(extra),
  rem: 16,
  viewport: 1200,
  inner: undefined,
  page: undefined
});

const CONTEXT = { scope: Scope.Element, state: undefined, breakpoint: undefined, theme: undefined, cls: undefined };

describe('commonOf', () => {
  it('shows the value every element shares', () => {
    const common = commonOf([styles({}), styles({})]);

    expect(common['font-size']).toBe(16);
    expect(common['font-weight']).toBe('400');
    expect(common['font-family']).toBe('Inter');
  });

  it('marks a field mixed when the elements differ', () => {
    const common = commonOf([styles({ 'font-size': '14px' }), styles({ 'font-size': '20px' })]);

    expect(common['font-size']).toBe(MIXED);
    expect(common['font-weight']).toBe('400');
  });

  it('covers typography, colour, fill and spacing', () => {
    expect(MULTI_ROW_NAMES).toEqual(expect.arrayContaining(['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'color', 'fill', 'padding-x', 'padding-y']));
  });

  it('every listed field is a real row', () => {
    expect(MULTI_ROW_NAMES.every((name) => ROWS.some((r) => r.name === name))).toBe(true);
  });
});

describe('askOf', () => {
  it('addresses the element by its source and carries its own rem and viewport', () => {
    const ask = askOf(pick(4), row('font-size'), '24px', undefined, CONTEXT);

    expect(ask).toMatchObject({ at: 'src/A.svelte:4:3', prop: LiveProp.FontSize, value: '24px', rem: 16, viewport: 1200, css: { 'font-size': '24px' } });
  });

  it('carries the previous value, the selector and the page', () => {
    const ask = askOf({ ...pick(4), selector: 'h1' }, row('font-size'), '24px', undefined, { ...CONTEXT, route: '/pricing' });

    expect(ask).toMatchObject({ was: '16', selector: 'h1', route: '/pricing' });
  });

  it('omits a previous value the element does not have', () => {
    const ask = askOf({ ...pick(4), styles: { ...styles({}), color: '' } }, row('color'), '#fff', undefined, CONTEXT);

    expect(ask.was).toBeUndefined();
  });
});

describe('multiAsksOf', () => {
  it('writes one ask per selected element, same field and value', () => {
    const asks = multiAsksOf([pick(2), pick(5), pick(9)], row('text-align'), 'text-center', undefined, CONTEXT);

    expect(asks.map((a) => a.at)).toEqual(['src/A.svelte:2:3', 'src/A.svelte:5:3', 'src/A.svelte:9:3']);
    expect(asks.every((a) => a.family === ClassFamily.TextAlign && a.value === 'text-center')).toBe(true);
  });

  it('keeps the colour token on every ask', () => {
    const asks = multiAsksOf([pick(2), pick(5)], row('color'), 'var(--color-brand)', 'brand', CONTEXT);

    expect(asks.map((a) => a.token)).toEqual(['brand', 'brand']);
  });
});

describe('sharedValue', () => {
  it('reads a colour the elements agree on', () => {
    expect(sharedValue(row('color'), [styles({}), styles({})])).toBe('rgb(0, 0, 0)');
  });

  it('is mixed when one element differs', () => {
    expect(sharedValue(row('color'), [styles({}), styles({}), styles({ color: 'rgb(255, 0, 0)' })])).toBe(MIXED);
  });
});

describe('MULTI_SECTIONS', () => {
  it('offers typography, spacing and fill', () => {
    expect(MULTI_SECTIONS).toEqual([Section.Typography, Section.Spacing, Section.Fill]);
  });
});
