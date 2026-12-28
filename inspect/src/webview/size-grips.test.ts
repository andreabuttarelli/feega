import { describe, expect, it } from 'vitest';
import { Snap } from './snap';
import { SizeGrip, sizeGripsOf, shownSizes, shownText, sizedBy, startSizeOf } from './size-grips';

const STEPS = [0, 64, 128, 192, 256, 320].map((px) => ({ px, name: String(px / 4) }));
const START = { w: 200, h: 100 };

describe('sizeGripsOf', () => {
  it('offers three grips on a block', () => {
    expect(sizeGripsOf({ display: 'block' }).map((g) => g.id)).toEqual([SizeGrip.Width, SizeGrip.Height, SizeGrip.Both]);
  });

  it('offers none on an inline element', () => {
    expect(sizeGripsOf({ display: 'inline' })).toEqual([]);
  });
});

describe('sizedBy', () => {
  it('changes only the width from the right edge', () => {
    const out = sizedBy(START, SizeGrip.Width, { dx: 30, dy: 50 }, 1, null, Snap.On);
    expect(out.width?.px).toBe(230);
    expect(out.height).toBeUndefined();
  });

  it('changes only the height from the bottom edge', () => {
    const out = sizedBy(START, SizeGrip.Height, { dx: 30, dy: -20 }, 1, null, Snap.On);
    expect(out.height?.px).toBe(80);
    expect(out.width).toBeUndefined();
  });

  it('changes both from the corner', () => {
    const out = sizedBy(START, SizeGrip.Both, { dx: 10, dy: 10 }, 1, null, Snap.On);
    expect([out.width?.px, out.height?.px]).toEqual([210, 110]);
  });

  it('divides the pointer travel by the canvas zoom', () => {
    expect(sizedBy(START, SizeGrip.Width, { dx: 50, dy: 0 }, 0.5, null, Snap.On).width?.px).toBe(300);
  });

  it('snaps to the scale and names the step', () => {
    const out = sizedBy(START, SizeGrip.Width, { dx: 60, dy: 0 }, 1, STEPS, Snap.On);
    expect(out.width).toEqual({ px: 256, step: STEPS[4] });
  });

  it('stays free with snapping off', () => {
    expect(sizedBy(START, SizeGrip.Width, { dx: 60, dy: 0 }, 1, STEPS, Snap.Off).width).toEqual({ px: 260, step: null });
  });

  it('never goes below one pixel', () => {
    expect(sizedBy(START, SizeGrip.Width, { dx: -900, dy: 0 }, 1, null, Snap.On).width?.px).toBe(1);
  });
});

describe('startSizeOf', () => {
  const box = { x: 0, y: 0, width: 224, height: 128 };

  it('starts from the size CSS reports, not the padded outline', () => {
    expect(startSizeOf({ width: '192px', height: '96px' }, box)).toEqual({ w: 192, h: 96 });
  });

  it('falls back to the outline when CSS says auto', () => {
    expect(startSizeOf({ width: 'auto', height: 'auto' }, box)).toEqual({ w: 224, h: 128 });
  });
});

describe('shownSizes', () => {
  it('puts the written size where the panel reads it', () => {
    const out = shownSizes({ width: '192px', 'width-mode': 'auto', height: '96px' }, { width: { px: 320, step: null } });
    expect(out).toEqual({ width: '320px', height: '96px' });
  });

  it('marks a cleared side as auto', () => {
    expect(shownSizes({ width: '192px' }, { width: null })).toEqual({ width: '192px', 'width-mode': 'auto' });
  });
});

describe('shownText', () => {
  const step = { px: 320, name: '80' };

  it('names the written size and its step', () => {
    expect(shownText({ px: 320, step }, 320)).toBe('320px · 80');
  });

  it('adds what the parent really allows', () => {
    expect(shownText({ px: 320, step }, 285)).toBe('320px · 80, shown 285');
  });

  it('ignores a pixel of rounding', () => {
    expect(shownText({ px: 320, step: null }, 319)).toBe('320px');
  });
});
