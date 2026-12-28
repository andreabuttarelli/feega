import { describe, expect, it } from 'vitest';
import {
  Motion,
  PictureSlot,
  PicturesKind,
  Reveal,
  Side,
  beginWipe,
  finishWipe,
  frameOf,
  holdNow,
  isSmall,
  pickSide,
  picturesKindOf,
  regionLabel,
  releaseHold,
  startCompare,
  visibleSide
} from './compare';

const VIEW = { width: 350, height: 300 };
const PHONE = 390 / 844;
const HEADLINE = { x: 0.05, y: 0.1, w: 0.9, h: 0.16 };
const BUTTON = { x: 0.06, y: 0.2, w: 0.45, h: 0.06 };

describe('frameOf', () => {
  it('shows the whole width when the change is wide', () => {
    expect(frameOf(HEADLINE, VIEW, PHONE).zoom).toBe(1);
  });

  it('zooms in on a small change', () => {
    expect(frameOf(BUTTON, VIEW, PHONE).zoom).toBeGreaterThan(1.5);
  });

  it('never zooms past the limit', () => {
    expect(frameOf({ x: 0.5, y: 0.5, w: 0.01, h: 0.01 }, VIEW, PHONE).zoom).toBeLessThanOrEqual(2.4);
  });

  it('centres on the middle of the change', () => {
    const { focus } = frameOf(BUTTON, VIEW, PHONE);

    expect(focus.x).toBeCloseTo(0.285, 5);
    expect(focus.y).toBeCloseTo(0.23, 5);
  });
});

describe('isSmall', () => {
  it('is true for a button and false for a headline block', () => {
    expect(isSmall(BUTTON)).toBe(true);
    expect(isSmall(HEADLINE)).toBe(false);
  });
});

describe('regionLabel', () => {
  it('says which place of how many', () => {
    expect(regionLabel(1, 3)).toBe('2 of 3');
  });

  it('says nothing for a single place', () => {
    expect(regionLabel(0, 1)).toBeNull();
  });
});

describe('before and after reveal', () => {
  it('opens on Now, wipes once to New, and rests', () => {
    const opened = startCompare(Motion.Full);
    expect(opened).toEqual({ shown: Side.Now, reveal: Reveal.Opening, holding: false });
    expect(visibleSide(opened)).toBe(Side.Now);

    const wiping = beginWipe(opened);
    expect(wiping).toEqual({ shown: Side.New, reveal: Reveal.Wiping, holding: false });
    expect(visibleSide(wiping)).toBe(Side.New);

    const resting = finishWipe(wiping);
    expect(resting).toEqual({ shown: Side.New, reveal: Reveal.Resting, holding: false });
    expect(beginWipe(resting)).toEqual(resting);
  });

  it('rests on New immediately when motion is reduced', () => {
    const state = startCompare(Motion.Reduced);

    expect(state).toEqual({ shown: Side.New, reveal: Reveal.Resting, holding: false });
    expect(visibleSide(state)).toBe(Side.New);
  });

  it('switches immediately on tap and cancels a pending auto-wipe', () => {
    const picked = pickSide(startCompare(Motion.Full), Side.New);

    expect(picked).toEqual({ shown: Side.New, reveal: Reveal.Resting, holding: false });
    expect(beginWipe(picked)).toEqual(picked);

    const backToNow = pickSide(picked, Side.Now);
    expect(visibleSide(backToNow)).toBe(Side.Now);
  });

  it('shows Now while held and returns to the picked side on release', () => {
    const resting = finishWipe(beginWipe(startCompare(Motion.Full)));
    const held = holdNow(resting);

    expect(visibleSide(held)).toBe(Side.Now);
    expect(visibleSide(releaseHold(held))).toBe(Side.New);
  });

  it('lands on New after releasing a hold started during opening', () => {
    const held = holdNow(startCompare(Motion.Full));

    expect(visibleSide(held)).toBe(Side.Now);
    expect(visibleSide(releaseHold(held))).toBe(Side.New);
  });
});

describe('picturesKindOf', () => {
  it('recognises a pair, a new page, and missing pictures', () => {
    expect(picturesKindOf(PictureSlot.Ready, PictureSlot.Ready)).toBe(PicturesKind.Both);
    expect(picturesKindOf(PictureSlot.Missing, PictureSlot.Ready)).toBe(PicturesKind.NewPage);
    expect(picturesKindOf(PictureSlot.Missing, PictureSlot.Missing)).toBe(PicturesKind.Missing);
    expect(picturesKindOf(PictureSlot.Ready, PictureSlot.Missing)).toBe(PicturesKind.Missing);
  });
});
