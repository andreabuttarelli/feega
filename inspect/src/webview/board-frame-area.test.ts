import { describe, expect, it } from 'vitest';
import { blankComponent, setVariantProps, addVariant, withArea } from '../../../packages/boards/src/component';
import { componentUrlOf, probeUrlOf } from './board-frame';

const BASE = 'http://127.0.0.1:5173';
const spec = withArea(addVariant(setVariantProps(blankComponent('src/Hero.tsx', 'Hero'), 0, { tone: 'a' }), 0), { w: 1280 });
const paramsOf = (url: string | null) => new URL(url!).searchParams;

describe('the address of a component on a board', () => {
  it('says which sides of the area the file fixes, so the first picture is laid out right', () => {
    const params = paramsOf(componentUrlOf(BASE, spec, {}));

    expect(params.has('fixw')).toBe(true);
    expect(params.has('fixh')).toBe(false);
  });

  it('carries a revision that tells the fixed sides apart', () => {
    expect(paramsOf(componentUrlOf(BASE, spec, {})).get('rev')).not.toBe(paramsOf(componentUrlOf(BASE, blankComponent('src/Hero.tsx', 'Hero'), {})).get('rev'));
  });
});

describe('the address a component is measured at', () => {
  it('fills a container on both sides, with only its first variant and no width of its own', () => {
    const params = paramsOf(probeUrlOf(BASE, { ...spec, width: 300 }));

    expect(params.has('probe')).toBe(true);
    expect(params.has('fixw')).toBe(true);
    expect(params.has('fixh')).toBe(true);
    expect(params.has('width')).toBe(false);
    expect(JSON.parse(params.get('variants')!)).toHaveLength(1);
  });

  it('has no address when no dev server is running', () => {
    expect(probeUrlOf(null, spec)).toBeNull();
  });
});
