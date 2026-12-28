import { describe, expect, it } from 'vitest';
import { Snap } from './snap';
import { SizeGrip, sizeGripsOf, grown, sizedBy, startSizeOf } from './size-grips';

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

describe('grown', () => {
  it('follows the dragged size so the grips stay on the edges', () => {
    const box = { x: 10, y: 20, width: 224, height: 128 };
    expect(grown(box, { w: 192, h: 96 }, { width: { px: 300, step: null } })).toEqual({ x: 10, y: 20, width: 332, height: 128 });
  });
});
