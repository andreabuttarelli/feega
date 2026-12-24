import { describe, expect, it } from 'vitest';
import { ControlsKind, PANEL_DEFAULT_PX, PANEL_MAX_PX, PANEL_MIN_PX, Pointer, clampPanel, closedFrom, closedRaw, controlsKindOf, pointerOf, widthFrom } from './controls-bar';

describe('controlsKindOf', () => {
  it('a mouse gets the whole properties panel, a finger gets the tiles', () => {
    expect(controlsKindOf(Pointer.Fine)).toBe(ControlsKind.Panel);
    expect(controlsKindOf(Pointer.Coarse)).toBe(ControlsKind.Tiles);
  });

  it('reads the pointer from the media query', () => {
    expect(pointerOf(true)).toBe(Pointer.Coarse);
    expect(pointerOf(false)).toBe(Pointer.Fine);
  });
});

describe('the panel width', () => {
  it('stays between 280 and 420', () => {
    expect(clampPanel(100)).toBe(PANEL_MIN_PX);
    expect(clampPanel(900)).toBe(PANEL_MAX_PX);
    expect(clampPanel(333.4)).toBe(333);
    expect([PANEL_MIN_PX, PANEL_MAX_PX]).toEqual([280, 420]);
  });

  it('comes back as it was saved, clamped, and falls back when it is not a width', () => {
    expect(widthFrom('360')).toBe(360);
    expect(widthFrom('999')).toBe(PANEL_MAX_PX);
    expect(widthFrom(null)).toBe(PANEL_DEFAULT_PX);
    expect(widthFrom('wide')).toBe(PANEL_DEFAULT_PX);
  });
});

describe('the sections left open or closed', () => {
  const fallback = { Size: true, Stroke: true };

  it('keeps what the person chose and the default for a section never touched', () => {
    expect(closedFrom(JSON.stringify({ Size: false }), fallback)).toEqual({ Size: false, Stroke: true });
  });

  it('ignores a saved value that is broken', () => {
    expect(closedFrom('{oops', fallback)).toEqual(fallback);
    expect(closedFrom(null, fallback)).toEqual(fallback);
    expect(closedFrom(JSON.stringify({ Size: 'no', Other: false }), fallback)).toEqual(fallback);
  });

  it('round-trips', () => {
    expect(closedFrom(closedRaw({ Size: false, Stroke: true }), fallback)).toEqual({ Size: false, Stroke: true });
  });
});
