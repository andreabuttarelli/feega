import { describe, expect, it } from 'vitest';
import { ALL_SIZES, DEFAULT_BREAKPOINTS, Direction, rangeName, targetOf } from '@feega/live-edit/breakpoints';
import { FOLLOW, badgeText, frameTarget, overrideTitle, reachItems, rowOverrides, writeTarget } from './responsive';
import { ROWS } from './controls';

const FIXED = true;
const FULL = false;

describe('writeTarget', () => {
  it('follows the preview width on a fixed size', () => {
    expect(writeTarget(FOLLOW, FIXED, DEFAULT_BREAKPOINTS, 800)).toBe('md');
  });

  it('writes the base below the smallest breakpoint', () => {
    expect(writeTarget(FOLLOW, FIXED, DEFAULT_BREAKPOINTS, 375)).toBe(ALL_SIZES);
  });

  it('leaves the old behaviour on the full panel', () => {
    expect(writeTarget(FOLLOW, FULL, DEFAULT_BREAKPOINTS, 1400)).toBeUndefined();
  });

  it('honours an explicit choice whatever the width', () => {
    expect(writeTarget(ALL_SIZES, FIXED, DEFAULT_BREAKPOINTS, 1400)).toBe(ALL_SIZES);
    expect(writeTarget('lg', FIXED, DEFAULT_BREAKPOINTS, 375)).toBe('lg');
    expect(writeTarget('lg', FULL, DEFAULT_BREAKPOINTS, 375)).toBe('lg');
  });

  it('falls back to following when the chosen breakpoint is gone', () => {
    expect(writeTarget('tablet', FIXED, DEFAULT_BREAKPOINTS, 800)).toBe('md');
  });
});

describe('badgeText', () => {
  it('names the breakpoint and its width', () => {
    expect(badgeText(DEFAULT_BREAKPOINTS, 'md', 800)).toBe('editing: md ≥ 768px');
  });

  it('says all sizes', () => {
    expect(badgeText(DEFAULT_BREAKPOINTS, ALL_SIZES, 800)).toBe('editing: all sizes');
  });

  it('shows the width when it is automatic', () => {
    expect(badgeText(DEFAULT_BREAKPOINTS, undefined, 1100)).toBe('editing: auto · 1100px');
  });

  it('uses ≤ desktop-first and drops a name that repeats the width', () => {
    const desk = { direction: Direction.DesktopFirst, points: [{ name: '768px', px: 768 }] };
    expect(badgeText(desk, '768px', 700)).toBe('editing: ≤ 768px');
  });
});

describe('reachItems', () => {
  it('lists follow, all sizes, then each breakpoint', () => {
    const items = reachItems(DEFAULT_BREAKPOINTS);
    expect(items.slice(0, 3).map((i) => i.id)).toEqual([FOLLOW, ALL_SIZES, 'sm']);
    expect(items.find((i) => i.id === 'md')?.label).toBe('md ≥ 768px');
  });
});

describe('rowOverrides', () => {
  const row = (name: string) => ROWS.find((r) => r.name === name)!;

  it('finds the breakpoints that override a property', () => {
    expect(rowOverrides(row('font-size'), 'text-base md:text-lg lg:text-xl', DEFAULT_BREAKPOINTS)).toEqual(['md', 'lg']);
  });

  it('finds an overridden class family', () => {
    expect(rowOverrides(row('width'), 'w-full md:w-1/2', DEFAULT_BREAKPOINTS)).toEqual(['md']);
    expect(rowOverrides(row('max-width'), 'max-w-prose md:max-w-[720px]', DEFAULT_BREAKPOINTS)).toEqual(['md']);
    expect(rowOverrides(row('max-width'), 'w-full md:w-1/2', DEFAULT_BREAKPOINTS)).toEqual([]);
  });

  it('is empty without overrides', () => {
    expect(rowOverrides(row('font-size'), 'text-base flex md:flex', DEFAULT_BREAKPOINTS)).toEqual([]);
  });
});

describe('overrideTitle', () => {
  it('lists where the value is overridden', () => {
    expect(overrideTitle(['md', 'lg'], DEFAULT_BREAKPOINTS)).toBe('Overridden at md ≥ 768px, lg ≥ 1024px');
  });
});

describe('frameTarget', () => {
  const desktopFirst = { direction: Direction.DesktopFirst, points: [{ name: 'phone', px: 480 }, { name: 'tablet', px: 768 }] };

  it('writes the base for the desktop frame', () => {
    expect(frameTarget(FOLLOW, 1440, DEFAULT_BREAKPOINTS)).toEqual({ target: ALL_SIZES, device: 'Desktop' });
  });

  it('caps the tablet frame between its breakpoint and the next', () => {
    expect(frameTarget(FOLLOW, 768, DEFAULT_BREAKPOINTS)).toEqual({ target: rangeName(768, 1024), device: 'Tablet' });
  });

  it('caps the phone frame below the tablet breakpoint', () => {
    expect(frameTarget(FOLLOW, 390, DEFAULT_BREAKPOINTS)).toEqual({ target: rangeName(null, 768), device: 'Phone' });
  });

  it('caps a desktop-first project the same way', () => {
    expect(frameTarget(FOLLOW, 768, desktopFirst)).toEqual({ target: rangeName(768, 1024), device: 'Tablet' });
    expect(frameTarget(FOLLOW, 390, desktopFirst)).toEqual({ target: rangeName(null, 768), device: 'Phone' });
  });

  it('writes only above desktop for a frame at the first breakpoint past it', () => {
    expect(frameTarget(FOLLOW, 1920, DEFAULT_BREAKPOINTS)).toEqual({ target: rangeName(1536, null), device: 'XL' });
    expect(frameTarget(FOLLOW, 1536, DEFAULT_BREAKPOINTS)).toEqual({ target: rangeName(1536, null), device: 'XL' });
  });

  it('keeps a frame past desktop on the base when the project has no breakpoint above it', () => {
    const none = { direction: Direction.MobileFirst, points: [{ name: 'md', px: 768 }] };

    expect(frameTarget(FOLLOW, 1920, none)).toEqual({ target: ALL_SIZES, device: '1920px' });
  });

  it('follows the real frame width, not the preset name', () => {
    expect(frameTarget(FOLLOW, 800, DEFAULT_BREAKPOINTS)).toEqual({ target: rangeName(768, 1024), device: '800px' });
  });

  it('keeps a manual choice and still names the device', () => {
    expect(frameTarget('lg', 768, DEFAULT_BREAKPOINTS)).toEqual({ target: 'lg', device: 'Tablet' });
    expect(frameTarget(ALL_SIZES, 768, DEFAULT_BREAKPOINTS)).toEqual({ target: ALL_SIZES, device: 'Tablet' });
  });

  it('has no frame scope without a selection', () => {
    expect(frameTarget(FOLLOW, null, DEFAULT_BREAKPOINTS)).toBeNull();
  });
});

describe('frame scope to written place', () => {
  it('tablet and phone land in capped media queries, desktop in the base rule', () => {
    const at = (width: number) => targetOf(DEFAULT_BREAKPOINTS, frameTarget(FOLLOW, width, DEFAULT_BREAKPOINTS)!.target);

    expect(at(768)?.media).toBe('(min-width: 768px) and (max-width: 1023px)');
    expect(at(390)?.media).toBe('(max-width: 767px)');
    expect(at(1440)).toEqual({ variant: '', media: null });
    expect(at(1920)).toEqual({ variant: '2xl', media: '(min-width: 1536px)' });
  });
});

describe('badgeText with a device', () => {
  it('describes a tablet range and a phone range', () => {
    expect(badgeText(DEFAULT_BREAKPOINTS, rangeName(768, 1024), 768, 'Tablet')).toBe('editing: Tablet · 768–1023px');
    expect(badgeText(DEFAULT_BREAKPOINTS, rangeName(null, 768), 390, 'Phone')).toBe('editing: Phone · <768px');
  });

  it('describes the XL range', () => {
    expect(badgeText(DEFAULT_BREAKPOINTS, rangeName(1536, null), 1920, 'XL')).toBe('editing: XL · ≥1536px');
  });

  it('prefixes the device', () => {
    expect(badgeText(DEFAULT_BREAKPOINTS, 'md', 768, 'Tablet')).toBe('editing: Tablet · md ≥ 768px');
    expect(badgeText(DEFAULT_BREAKPOINTS, ALL_SIZES, 1440, 'Desktop')).toBe('editing: Desktop · all sizes');
  });
});
