import { describe, expect, it } from 'vitest';
import type { CanvasFrame } from './canvas-layout';
import { PageHeight, framesBounds, heightChoiceOf, heightFor, heightPrefs, heightNoticeDone, noticeDue, pagesBytes, shownHeight, withPageHeight, NOTICE_BYTES } from './page-height';
import { Size, SIZES } from './sizes';

const card = (size: Size, x: number, height = 3000): CanvasFrame => ({ key: `/::${size}`, route: '/', size, dynamic: false, target: '/', x, y: 10, width: SIZES[size].width!, height, pageHeight: height });

describe('page height', () => {
  it('keeps the page height in Full page', () => {
    expect(heightFor(Size.Desktop, PageHeight.Full)).toBeNull();
  });

  it('gives desktop, laptop and XL a 16:9 card', () => {
    expect(heightFor(Size.Desktop, PageHeight.Classic)).toBe(810);
    expect(heightFor(Size.Laptop, PageHeight.Classic)).toBe(720);
    expect(heightFor(Size.Xl, PageHeight.Classic)).toBe(1080);
  });

  it('gives tablets 3:4 and turns landscape into 4:3', () => {
    expect(heightFor(Size.Tablet, PageHeight.Classic)).toBe(1024);
    expect(heightFor(Size.TabletLandscape, PageHeight.Classic)).toBe(768);
  });

  it('gives phones 9:16 and turns landscape into 16:9', () => {
    expect(heightFor(Size.Phone, PageHeight.Classic)).toBe(693);
    expect(heightFor(Size.Iphone15Landscape, PageHeight.Classic)).toBe(479);
  });

  it('uses the real device heights in Device screen', () => {
    expect(heightFor(Size.Desktop, PageHeight.Device)).toBe(SIZES[Size.Desktop].height);
    expect(heightFor(Size.Phone, PageHeight.Device)).toBe(844);
    expect(heightFor(Size.Iphone15, PageHeight.Device)).toBe(852);
  });

  it('leaves a size with no width on the page height', () => {
    expect(heightFor(Size.Custom, PageHeight.Classic)).toBeNull();
    expect(heightFor(Size.Full, PageHeight.Device)).toBeNull();
  });

  it('fixes the height of every card and leaves Full page alone', () => {
    const cards = [card(Size.Desktop, 0), card(Size.Phone, 1600)];

    expect(withPageHeight(cards, PageHeight.Full)).toBe(cards);
    expect(withPageHeight(cards, PageHeight.Classic).map((one) => [one.height, one.pageHeight])).toEqual([[810, 810], [693, 693]]);
  });

  it('keeps the position and width of the cards', () => {
    const [fixed] = withPageHeight([card(Size.Desktop, 40)], PageHeight.Device);

    expect(fixed).toMatchObject({ x: 40, y: 10, width: 1440 });
  });

  it('saves the choice and reads it back', () => {
    for (const choice of Object.values(PageHeight)) {
      expect(heightChoiceOf(heightPrefs(choice, false))).toBe(choice);
    }
  });

  it('falls back to Full page when nothing or nonsense was saved', () => {
    expect(heightChoiceOf(undefined)).toBe(PageHeight.Full);
    expect(heightChoiceOf({ pageHeight: 'tall' })).toBe(PageHeight.Full);
  });

  it('bounds the fixed cards from the same origin as the page', () => {
    const cards = withPageHeight([card(Size.Desktop, 0), card(Size.Phone, 1600)], PageHeight.Classic);

    expect(framesBounds(cards, { x: 0, y: 0, width: 9, height: 9 })).toEqual({ x: 0, y: 0, width: 1990, height: 820 });
  });

  it('weighs the cards as width x height x dpr squared x 4 bytes', () => {
    expect(pagesBytes([card(Size.Desktop, 0, 1000), card(Size.Phone, 1600, 1000)], 2)).toBe((1440 * 1000 + SIZES[Size.Phone].width! * 1000) * 4 * 4);
  });

  it('asks once, only in Full page, when the cards weigh enough', () => {
    const heavy = NOTICE_BYTES;
    const light = NOTICE_BYTES - 1;

    expect(noticeDue({ choice: PageHeight.Full, bytes: heavy, done: false })).toBe(true);
    expect(noticeDue({ choice: PageHeight.Full, bytes: light, done: false })).toBe(false);
    expect(noticeDue({ choice: PageHeight.Classic, bytes: heavy, done: false })).toBe(false);
    expect(noticeDue({ choice: PageHeight.Full, bytes: heavy, done: true })).toBe(false);
  });

  it('remembers that the notice was answered', () => {
    expect(heightPrefs(PageHeight.Full, true)).toEqual({ pageHeight: 'full', pageHeightNoticeDone: true });
    expect(heightNoticeDone({ pageHeightNoticeDone: true })).toBe(true);
    expect(heightNoticeDone(undefined)).toBe(false);
  });

  it('labels a fixed card with its real height and a Full page card with the device height', () => {
    const [fixed] = withPageHeight([card(Size.Desktop, 0)], PageHeight.Classic);

    expect(shownHeight(fixed, 900, PageHeight.Classic)).toBe(810);
    expect(shownHeight(card(Size.Desktop, 0), 900, PageHeight.Full)).toBe(900);
    expect(shownHeight(card(Size.Custom, 0, 700), null, PageHeight.Classic)).toBe(700);
  });
});
