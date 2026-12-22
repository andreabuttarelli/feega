import { describe, expect, it } from 'vitest';
import { ACTIONS_WIDTH, Rest, clampDrag, settle } from './swipe-row';

describe('settle', () => {
  it('opens when dragged past a third of the actions', () => {
    expect(settle(-ACTIONS_WIDTH * 0.4, Rest.Closed)).toBe(Rest.Open);
  });

  it('stays closed on a short drag', () => {
    expect(settle(-ACTIONS_WIDTH * 0.2, Rest.Closed)).toBe(Rest.Closed);
  });

  it('closes when an open row is pulled back a little', () => {
    expect(settle(ACTIONS_WIDTH * 0.4, Rest.Open)).toBe(Rest.Closed);
  });

  it('stays open on a short pull back', () => {
    expect(settle(ACTIONS_WIDTH * 0.1, Rest.Open)).toBe(Rest.Open);
  });

  it('never opens on a drag to the right', () => {
    expect(settle(ACTIONS_WIDTH, Rest.Closed)).toBe(Rest.Closed);
  });
});

describe('clampDrag', () => {
  it('stops at the width of the actions, never past them', () => {
    expect(clampDrag(Rest.Closed, -ACTIONS_WIDTH * 3)).toBe(-ACTIONS_WIDTH);
    expect(clampDrag(Rest.Open, ACTIONS_WIDTH * 3)).toBe(0);
  });
});
