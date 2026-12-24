export enum Pointer {
  Fine = 'fine',
  Coarse = 'coarse'
}

export enum ControlsKind {
  Tiles = 'tiles',
  Panel = 'panel'
}

export const PANEL_MIN_PX = 280;
export const PANEL_MAX_PX = 420;
export const PANEL_DEFAULT_PX = 320;

const KIND_OF: Record<Pointer, ControlsKind> = { [Pointer.Fine]: ControlsKind.Panel, [Pointer.Coarse]: ControlsKind.Tiles };

export const pointerOf = (coarse: boolean): Pointer => (coarse ? Pointer.Coarse : Pointer.Fine);

export const controlsKindOf = (pointer: Pointer): ControlsKind => KIND_OF[pointer];

export const clampPanel = (px: number): number => Math.min(PANEL_MAX_PX, Math.max(PANEL_MIN_PX, Math.round(px)));

export const widthFrom = (raw: string | null): number => {
  const px = Number(raw);

  return raw === null || !Number.isFinite(px) ? PANEL_DEFAULT_PX : clampPanel(px);
};

export const closedRaw = (closed: Record<string, boolean>): string => JSON.stringify(closed);

export const closedFrom = (raw: string | null, fallback: Record<string, boolean>): Record<string, boolean> => {
  try {
    const saved = JSON.parse(raw ?? '{}') as Record<string, unknown>;

    return Object.fromEntries(Object.entries(fallback).map(([name, closed]) => [name, typeof saved[name] === 'boolean' ? (saved[name] as boolean) : closed]));
  } catch {
    return fallback;
  }
};

const WIDTH_KEY = 'feega.controls.width';
const SECTIONS_KEY = 'feega.controls.closed';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
};

export const savedWidth = (): number => widthFrom(read(WIDTH_KEY));

export const saveWidth = (px: number) => write(WIDTH_KEY, String(clampPanel(px)));

export const savedClosed = (fallback: Record<string, boolean>): Record<string, boolean> => closedFrom(read(SECTIONS_KEY), fallback);

export const saveClosed = (closed: Record<string, boolean>) => write(SECTIONS_KEY, closedRaw(closed));
