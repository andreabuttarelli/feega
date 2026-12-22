import type { CanvasFrame } from './canvas-layout';
import type { CanvasView } from './canvas-view';
import { Immersion, stageOf, type Stage } from './device-stage';
import { frameKey } from './flow-boxes';
import { Size } from './sizes';

export enum PageMode {
  Canvas = 'canvas',
  Single = 'single'
}

export enum Layout {
  SideBySide = 'side-by-side',
  Staged = 'staged'
}

export enum ScrollBehaviour {
  PansCanvas = 'pans-canvas',
  InsideFrame = 'inside-frame'
}

export enum FrameHeight {
  Page = 'page',
  Stage = 'stage'
}

export enum Surface {
  Canvas = 'canvas',
  Bare = 'bare'
}

export enum BottomBar {
  Floating = 'floating',
  Docked = 'docked'
}

type ModeSpec = { label: string; layout: Layout; scroll: ScrollBehaviour; frameHeight: FrameHeight; surface: Surface; bar: BottomBar };

export const PAGE_MODES: Record<PageMode, ModeSpec> = {
  [PageMode.Canvas]: { label: 'Canvas', layout: Layout.SideBySide, scroll: ScrollBehaviour.PansCanvas, frameHeight: FrameHeight.Page, surface: Surface.Canvas, bar: BottomBar.Floating },
  [PageMode.Single]: { label: 'Single', layout: Layout.Staged, scroll: ScrollBehaviour.InsideFrame, frameHeight: FrameHeight.Stage, surface: Surface.Bare, bar: BottomBar.Docked }
};

const DEFAULT_DEVICE = Size.Full;

type Saved = { pageMode?: string; singleDevice?: string; singleWidth?: number };

export type Device = { size: Size; custom: number | null };

export type Placed = { frames: CanvasFrame[]; view: CanvasView | null };

const staged = (frames: CanvasFrame[], device: Device, area: Stage): Placed => {
  const template = frames.find((f) => f.size === Size.Desktop && !f.variant) ?? frames.find((f) => !f.variant);
  if (!template) {
    return { frames: [], view: null };
  }
  const stage = { w: area.w, h: Math.max(area.h, 1) };
  const box = stageOf(device.size, device.custom, stage, Immersion.Off);
  const height = stage.h / box.scale;
  const frame: CanvasFrame = { ...template, key: frameKey(template.route, device.size), size: device.size, x: 0, y: 0, width: box.width, height, pageHeight: height };

  return { frames: [frame], view: { scale: box.scale, x: box.left, y: 0 } };
};

const PLACE: Record<Layout, ((frames: CanvasFrame[], device: Device, area: Stage) => Placed) | null> = {
  [Layout.SideBySide]: null,
  [Layout.Staged]: staged
};

export function placeFor(mode: PageMode, frames: CanvasFrame[], device: Device, area: Stage): Placed {
  const place = PLACE[PAGE_MODES[mode].layout];

  return place === null ? { frames, view: null } : place(frames, device, area);
}

export const cardOf = ({ mode, device }: { mode: PageMode; device: Size }, route: string, picked: string | null): string =>
  PAGE_MODES[mode].layout === Layout.Staged ? frameKey(route, device) : (picked ?? frameKey(route, Size.Desktop));

export const modeFromPrefs = (saved: Saved | undefined): PageMode => Object.values(PageMode).find((mode) => mode === saved?.pageMode) ?? PageMode.Canvas;

export const singleOf = (saved: Saved | undefined): Size => Object.values(Size).find((size) => size === saved?.singleDevice) ?? DEFAULT_DEVICE;

export const customOf = (saved: Saved | undefined): number | null => saved?.singleWidth ?? null;

export const prefsOf = (mode: PageMode, device: Size, custom: number | null): Saved => ({ pageMode: mode, singleDevice: device, ...(custom === null ? {} : { singleWidth: custom }) });
