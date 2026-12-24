import { parsed, type Saved } from '../tab-bar';

export const WORK_VERSION = 1;

export type Camera = { scale: number; x: number; y: number };

export type WorkMemory = {
  v: typeof WORK_VERSION;
  tabs: Saved | null;
  split: string | null;
  wide: boolean;
  chatWidth: number | null;
  chat: string | null;
  scroll: number | null;
  draft: string;
  locale: string | null;
  mode: string | null;
  route: string | null;
  cameras: Record<string, Camera>;
  firstRun: boolean;
};

export const EMPTY_WORK: WorkMemory = { v: WORK_VERSION, tabs: null, split: null, wide: false, chatWidth: null, chat: null, scroll: null, draft: '', locale: null, mode: null, route: null, cameras: {}, firstRun: false };

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const finite = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

const cameraOf = (value: unknown): Camera | null => {
  const { scale, x, y } = (value ?? {}) as Partial<Camera>;

  return finite(scale) !== null && scale! > 0 && finite(x) !== null && finite(y) !== null ? { scale: scale!, x: x!, y: y! } : null;
};

const camerasOf = (value: unknown): Record<string, Camera> =>
  Object.fromEntries(
    Object.entries((value ?? {}) as Record<string, unknown>).flatMap(([key, one]) => {
      const camera = cameraOf(one);

      return camera ? [[key, camera]] : [];
    })
  );

export function workOf(raw: unknown): WorkMemory | null {
  if (typeof raw !== 'object' || raw === null || (raw as { v?: unknown }).v !== WORK_VERSION) {
    return null;
  }
  const saved = raw as Record<string, unknown>;

  return {
    v: WORK_VERSION,
    tabs: parsed(JSON.stringify(saved.tabs ?? null)),
    split: text(saved.split),
    wide: saved.wide === true,
    chatWidth: finite(saved.chatWidth),
    chat: text(saved.chat),
    scroll: finite(saved.scroll),
    draft: text(saved.draft) ?? '',
    locale: text(saved.locale),
    mode: text(saved.mode),
    route: text(saved.route),
    cameras: camerasOf(saved.cameras),
    firstRun: saved.firstRun === true
  };
}

export const draftOf = (work: WorkMemory | null, chat: string | null): string => (work && (work.chat === null || chat === null || work.chat === chat) ? work.draft : '');
