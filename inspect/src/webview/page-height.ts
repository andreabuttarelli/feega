import type { Bounds, CanvasFrame } from './canvas-layout';
import { SIZES, Size } from './sizes';

export enum PageHeight {
  Full = 'full',
  Classic = 'classic',
  Device = 'device'
}

export const PAGE_HEIGHTS: Record<PageHeight, string> = {
  [PageHeight.Full]: 'Full page',
  [PageHeight.Classic]: 'Classic',
  [PageHeight.Device]: 'Device screen'
};

export const PAGE_HEIGHT_NOTICE = 'Full-height pages use a lot of memory. Fixed\u2011size pages are lighter.';

export const RECOMMENDED = PageHeight.Device;

type Ratio = { w: number; h: number };

const WIDE: Ratio = { w: 16, h: 9 };
const TABLET: Ratio = { w: 3, h: 4 };
const TABLET_LANDSCAPE: Ratio = { w: 4, h: 3 };
const PHONE: Ratio = { w: 9, h: 16 };
const PHONE_LANDSCAPE: Ratio = { w: 16, h: 9 };

const CLASSIC: Partial<Record<Size, Ratio>> = {
  [Size.Desktop]: WIDE,
  [Size.Xl]: WIDE,
  [Size.Laptop]: WIDE,
  [Size.TabletLandscape]: TABLET_LANDSCAPE,
  [Size.Tablet]: TABLET,
  [Size.Ipad]: TABLET,
  [Size.IpadLandscape]: TABLET_LANDSCAPE,
  [Size.PhoneLarge]: PHONE,
  [Size.Phone]: PHONE,
  [Size.PhoneSmall]: PHONE,
  [Size.Iphone15]: PHONE,
  [Size.IphoneSe]: PHONE,
  [Size.Pixel8]: PHONE,
  [Size.Iphone15Landscape]: PHONE_LANDSCAPE,
  [Size.IphoneSeLandscape]: PHONE_LANDSCAPE,
  [Size.Pixel8Landscape]: PHONE_LANDSCAPE
};

export function heightFor(size: Size, choice: PageHeight): number | null {
  const { width, height } = SIZES[size];
  const ratio = CLASSIC[size];

  if (choice === PageHeight.Device) {
    return width === null ? null : height;
  }
  if (choice === PageHeight.Classic && ratio && width !== null) {
    return Math.round((width * ratio.h) / ratio.w);
  }

  return null;
}

export const shownHeight = (frame: CanvasFrame, nominal: number | null, choice: PageHeight): number => (heightFor(frame.size, choice) === null ? (nominal ?? frame.height) : frame.height);

export function withPageHeight(frames: CanvasFrame[], choice: PageHeight): CanvasFrame[] {
  if (choice === PageHeight.Full) {
    return frames;
  }

  return frames.map((frame) => {
    const height = frame.variant ? null : heightFor(frame.size, choice);

    return height === null ? frame : { ...frame, height, pageHeight: height };
  });
}

type Saved = { pageHeight?: string; pageHeightNoticeDone?: boolean };

export const heightChoiceOf = (saved: Saved | undefined): PageHeight => Object.values(PageHeight).find((choice) => choice === saved?.pageHeight) ?? PageHeight.Full;

export const heightNoticeDone = (saved: Saved | undefined): boolean => saved?.pageHeightNoticeDone === true;

export const heightPrefs = (choice: PageHeight, noticeDone: boolean): Saved => ({ pageHeight: choice, pageHeightNoticeDone: noticeDone });

const BYTES_PER_PIXEL = 4;

export const NOTICE_BYTES = 256 * 1024 * 1024;

export const pagesBytes = (frames: CanvasFrame[], dpr: number): number => frames.reduce((sum, frame) => sum + frame.width * frame.height * dpr * dpr * BYTES_PER_PIXEL, 0);

export const noticeDue = ({ choice, bytes, done }: { choice: PageHeight; bytes: number; done: boolean }): boolean => choice === PageHeight.Full && !done && bytes >= NOTICE_BYTES;

export function framesBounds(frames: CanvasFrame[], origin: Bounds): Bounds {
  const right = Math.max(origin.x, ...frames.map((frame) => frame.x + frame.width));
  const bottom = Math.max(origin.y, ...frames.map((frame) => frame.y + frame.height));

  return { x: origin.x, y: origin.y, width: right - origin.x, height: bottom - origin.y };
}
