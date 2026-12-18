import { describe, expect, it } from 'vitest';
import { ALL_SIZES, DEFAULT_BREAKPOINTS, Direction, rangeName, targetOf } from '@feega/live-edit/breakpoints';
import { FOLLOW, Mark, badgeText, frameTarget, markerOf, reachItems, resetAsks, rowRanges, textMarker, writeTarget } from './responsive';
import { stylePatch } from '@feega/live-edit/class-patch';
import { Scope, scopedRule } from '@feega/live-edit/scoped-rule';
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

describe('rowRanges', () => {
  const row = (name: string) => ROWS.find((r) => r.name === name)!;
  const PHONE = { low: null, high: 768 };
  const TABLET = { low: 768, high: 1024 };

  it('reads the ranges of a Tailwind property', () => {
    expect(rowRanges(row('font-size'), 'text-base max-md:text-sm md:max-lg:text-lg', [], DEFAULT_BREAKPOINTS)).toEqual([PHONE, TABLET]);
  });

  it('reads the ranges of a stylesheet property, shorthand included', () => {
    const layers = [
      { property: 'padding', range: PHONE },
      { property: 'font-size', range: TABLET }
    ];
    expect(rowRanges(row('padding-left'), '', layers, DEFAULT_BREAKPOINTS)).toEqual([PHONE]);
    expect(rowRanges(row('font-size'), '', layers, DEFAULT_BREAKPOINTS)).toEqual([TABLET]);
  });

  it('is empty without overrides', () => {
    expect(rowRanges(row('font-size'), 'text-base flex md:flex', [], DEFAULT_BREAKPOINTS)).toEqual([]);
  });
});

describe('markerOf', () => {
  const PHONE = { low: null, high: 768 };
  const TABLET = { low: 768, high: 1024 };

  it('marks a property overridden for the device it is shown on', () => {
    expect(markerOf([PHONE], 390, 'Phone', DEFAULT_BREAKPOINTS)).toEqual({ kind: Mark.Override, title: 'Override for Phone · click to remove', ranges: [PHONE] });
  });

  it('says nothing on a device the override does not reach', () => {
    expect(markerOf([PHONE], 768, 'Tablet', DEFAULT_BREAKPOINTS).kind).toBe(Mark.None);
  });

  it('hints on Desktop where a property is overridden elsewhere', () => {
    expect(markerOf([PHONE, TABLET], 1440, 'Desktop', DEFAULT_BREAKPOINTS)).toEqual({ kind: Mark.Elsewhere, title: 'Overridden on Phone, Tablet', ranges: [] });
  });

  it('counts a range that reaches the shown width even when it is wider than the device', () => {
    expect(markerOf([{ low: null, high: 1024 }], 390, 'Phone', DEFAULT_BREAKPOINTS).kind).toBe(Mark.Override);
    expect(markerOf([{ low: null, high: 1024 }], 768, 'Tablet', DEFAULT_BREAKPOINTS).kind).toBe(Mark.Override);
  });

  it('is empty without ranges', () => {
    expect(markerOf([], 1440, 'Desktop', DEFAULT_BREAKPOINTS).kind).toBe(Mark.None);
  });
});

describe('textMarker', () => {
  const variants = { base: 'Plan your launch', devices: [{ device: 'phone', text: 'Plan' }] };

  it('marks the text on the device that has its own', () => {
    expect(textMarker(variants, 'Phone')).toEqual({ kind: Mark.Override, title: 'Override for Phone · click to remove', ranges: [], text: 'Plan' });
  });

  it('shows the base text on a device without a variant', () => {
    expect(textMarker(variants, 'Tablet')).toEqual({ kind: Mark.None, title: '', ranges: [], text: 'Plan your launch' });
  });

  it('hints on Desktop which devices have their own text', () => {
    expect(textMarker({ ...variants, devices: [...variants.devices, { device: 'xl', text: 'Plan big' }] }, 'Desktop')).toEqual({ kind: Mark.Elsewhere, title: 'Overridden on Phone, XL', ranges: [], text: 'Plan your launch' });
  });
});

describe('resetting an override', () => {
  const row = (name: string) => ROWS.find((r) => r.name === name)!;
  const PHONE = { low: null, high: 768 };
  const pick = { source: ['src/routes/+page.svelte', 1, 1], styles: {}, rem: 16, viewport: 390 } as never;
  const context = { scope: 'element' } as never;

  it('asks to blank the property in the override range', () => {
    const [ask] = resetAsks(pick, row('font-size'), [PHONE], context);
    expect(ask.breakpoint).toBe(rangeName(null, 768));
    expect(ask.value).toBe('');
    expect(ask.css).toEqual({ 'font-size': '' });
  });

  it('blanks the shorthand the stylesheet declared rather than the row property', () => {
    const [ask] = resetAsks(pick, row('padding-left'), [PHONE], context, [{ property: 'padding', range: PHONE }]);
    expect(ask.css).toEqual({ padding: '' });
  });

  it('removes a Tailwind override from the source and keeps the base', async () => {
    const source = '<h1 class="text-5xl max-md:text-xl">Hi</h1>';
    const [ask] = resetAsks(pick, row('font-size'), [PHONE], context);
    const out = await stylePatch(async () => source, { file: 'a.svelte', line: 1, col: 1 }, { prop: ask.prop, family: ask.family, value: ask.value ?? '', side: ask.side, variant: targetOf(DEFAULT_BREAKPOINTS, ask.breakpoint!)!.variant });
    expect(out.files[0].after).toBe('<h1 class="text-5xl">Hi</h1>');
  });

  it('removes a stylesheet override from the source and keeps the base', async () => {
    const source = '<h1 class="title">Hi</h1>\n\n<style>\n  .title {\n    font-size: 48px;\n  }\n\n  @media (max-width: 767px) {\n    .title {\n      font-size: 28px;\n    }\n  }\n</style>\n';
    const [ask] = resetAsks(pick, row('font-size'), [PHONE], context);
    const out = await scopedRule(async () => source, { file: 'a.svelte', line: 1, col: 1 }, ask.css!, undefined, Scope.Class, undefined, undefined, targetOf(DEFAULT_BREAKPOINTS, ask.breakpoint!)!.media);
    expect(out.ok && out.change.after).toBe('<h1 class="title">Hi</h1>\n\n<style>\n  .title {\n    font-size: 48px;\n  }\n</style>\n');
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
