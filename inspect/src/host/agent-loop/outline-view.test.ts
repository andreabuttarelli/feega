import { describe, expect, it } from 'vitest';
import { contrastOf, hexOf, outlineView, type RawOutline } from './outline-view';

const heading = { role: 'heading', level: 1, text: 'Plan your launch', box: { x: 320, y: 96, w: 640, h: 56 }, color: 'rgb(17, 17, 17)', background: 'rgb(255, 255, 255)', font: { family: 'Inter', size: 48, weight: '700', line: 56 }, src: 'src/Hero.svelte:4:2' };

const raw = (elements: object[], omitted = 0) => ({ page: { title: 'Home', width: 1440, height: 2000, viewportHeight: 900 }, elements, omitted }) as RawOutline;

describe('colours', () => {
  it('writes rgb and rgba as hex', () => {
    expect(hexOf('rgb(17, 17, 17)')).toBe('#111111');
    expect(hexOf('rgba(255, 106, 26, 1)')).toBe('#ff6a1a');
  });

  it('measures the contrast of black on white as 21', () => {
    expect(contrastOf('rgb(0, 0, 0)', 'rgb(255, 255, 255)')).toBeCloseTo(21, 1);
  });
});

describe('outlineView', () => {
  it('writes one line per element with role, text, size, position, colours, font and source line', () => {
    expect(outlineView(raw([heading])).elements).toEqual(['h1 "Plan your launch" 640x56 @320,96 #111111 on #ffffff Inter 48/56 700 src/Hero.svelte:4']);
  });

  it('flags text that is hard to read', () => {
    const faint = { ...heading, role: 'text', level: undefined, font: { family: 'Inter', size: 16, weight: '400', line: 24 }, color: 'rgb(200, 200, 200)' };

    expect(outlineView(raw([faint])).elements[0]).toContain('contrast 1.7 low');
  });

  it('is lenient with large text', () => {
    const large = { ...heading, color: 'rgb(140, 140, 140)' };

    expect(outlineView(raw([large])).elements[0]).not.toContain('low');
  });

  it('leaves the source out when the element has none', () => {
    expect(outlineView(raw([{ ...heading, src: null }])).elements[0]).not.toContain('null');
  });

  it('names containers by their role and carries the omitted count and page facts', () => {
    const section = { role: 'section', text: '', box: { x: 0, y: 0, w: 1440, h: 600 }, color: 'rgb(0, 0, 0)', background: 'rgb(255, 255, 255)', font: { family: 'Inter', size: 16, weight: '400', line: null }, src: null };

    expect(outlineView(raw([section], 4))).toMatchObject({ page: { title: 'Home', width: 1440, height: 2000, viewportHeight: 900 }, omitted: 4, elements: ['section 1440x600 @0,0 #000000 on #ffffff Inter 16'] });
  });
});
