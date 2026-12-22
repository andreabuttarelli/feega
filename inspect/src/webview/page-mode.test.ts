import { describe, expect, it } from 'vitest';
import type { CanvasFrame } from './canvas-layout';
import { BottomBar, FrameHeight, PAGE_MODES, PageMode, ScrollBehaviour, Surface, cardOf, customOf, modeFromPrefs, placeFor, prefsOf, singleOf } from './page-mode';
import { Size, SIZES } from './sizes';

const frame = (size: Size, x: number, height = 3000): CanvasFrame => ({ key: `/::${size}`, route: '/', size, dynamic: false, target: '/', x, y: 10, width: SIZES[size].width!, height, pageHeight: height });

const all = [frame(Size.Desktop, 0), frame(Size.Phone, 1600), frame(Size.Tablet, 2200)];
const AREA = { w: 1200, h: 772 };
const STAGE_H = AREA.h;

describe('page modes', () => {
  it('declares layout, scroll, frame height and surface of both modes in one table', () => {
    expect(PAGE_MODES[PageMode.Canvas]).toMatchObject({ scroll: ScrollBehaviour.PansCanvas, frameHeight: FrameHeight.Page, surface: Surface.Canvas });
    expect(PAGE_MODES[PageMode.Single]).toMatchObject({ scroll: ScrollBehaviour.InsideFrame, frameHeight: FrameHeight.Stage, surface: Surface.Bare, bar: BottomBar.Docked });
    expect(PAGE_MODES[PageMode.Canvas].bar).toBe(BottomBar.Floating);
  });

  it('keeps every frame, untouched, on the canvas', () => {
    expect(placeFor(PageMode.Canvas, all, { size: Size.Phone, custom: null }, AREA)).toEqual({ frames: all, view: null });
  });

  it('fills the stage in Full size, at the origin, at 100%', () => {
    const { frames, view } = placeFor(PageMode.Single, all, { size: Size.Full, custom: null }, AREA);

    expect(frames).toHaveLength(1);
    expect(frames[0]).toMatchObject({ key: '/::full', size: Size.Full, x: 0, y: 0, width: 1200, height: STAGE_H });
    expect(view).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('centres a device at its width, as tall as the stage, like Play mode', () => {
    const { frames, view } = placeFor(PageMode.Single, all, { size: Size.Phone, custom: null }, AREA);

    expect(frames[0]).toMatchObject({ key: '/::phone', width: 390, height: STAGE_H });
    expect(view).toEqual({ scale: 1, x: 405, y: 0 });
  });

  it('scales a device wider than the stage down, and keeps the page filling the stage height', () => {
    const { frames, view } = placeFor(PageMode.Single, all, { size: Size.Desktop, custom: null }, { w: 720, h: STAGE_H });

    expect(view).toEqual({ scale: 0.5, x: 0, y: 0 });
    expect(frames[0]).toMatchObject({ width: 1440, height: STAGE_H / 0.5 });
  });

  it('builds the frame of any device from the menu, not only the canvas ones', () => {
    const { frames } = placeFor(PageMode.Single, all, { size: Size.Iphone15, custom: null }, AREA);

    expect(frames[0]).toMatchObject({ key: '/::iphone-15', route: '/', target: '/', width: 393 });
  });

  it('starts on the canvas when nothing is saved or the value is unknown', () => {
    expect(modeFromPrefs(undefined)).toBe(PageMode.Canvas);
    expect(modeFromPrefs({ pageMode: 'carousel' })).toBe(PageMode.Canvas);
  });

  it('restores the saved mode, device and custom width', () => {
    const saved = prefsOf(PageMode.Single, Size.Iphone15, 700);

    expect(modeFromPrefs(saved)).toBe(PageMode.Single);
    expect(singleOf(saved)).toBe(Size.Iphone15);
    expect(customOf(saved)).toBe(700);
  });

  it('starts in Full size when nothing is saved or the device is unknown', () => {
    expect(singleOf({ singleDevice: 'toaster' })).toBe(Size.Full);
    expect(singleOf(undefined)).toBe(Size.Full);
    expect(customOf(undefined)).toBeNull();
  });

  it('names the card the page is on in each mode, so the editor waits for one that exists', () => {
    const card = (mode: PageMode, device: Size, picked: string | null) => cardOf({ mode, device }, '/', picked);

    expect(card(PageMode.Canvas, Size.Full, null)).toBe('/::desktop');
    expect(card(PageMode.Canvas, Size.Full, '/::phone')).toBe('/::phone');

    for (const device of [Size.Full, Size.Phone]) {
      const [frame] = placeFor(PageMode.Single, all, { size: device, custom: null }, AREA).frames;
      expect(card(PageMode.Single, device, null)).toBe(frame.key);
      expect(card(PageMode.Single, device, '/::desktop')).toBe(frame.key);
    }
  });
});
