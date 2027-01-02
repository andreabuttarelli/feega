import { floatOf, type Float } from '../chat-float';
import { panelsOf, type Panels } from '../chat-panels';
import { savedWindows, type Saved as SavedWindows } from '../chat-windows';
import { fromSplit, layoutOf, type Layout } from '../pane-layout';
import { parsed, type Saved } from '../tab-bar';

export const WORK_VERSION = 1;

export type Camera = { scale: number; x: number; y: number };

export type WorkMemory = {
  v: typeof WORK_VERSION;
  tabs: Saved | null;
  layout: Layout | null;
  bar: unknown;
  wide: boolean;
  chatWidth: number | null;
  chat: string | null;
  float: Float | null;
  wins: SavedWindows | null;
  panels: Panels | null;
  scroll: number | null;
  draft: string;
  locale: string | null;
  cameras: Record<string, Camera>;
};

export const EMPTY_WORK: WorkMemory = { v: WORK_VERSION, tabs: null, layout: null, bar: [], wide: false, chatWidth: null, chat: null, float: null, wins: null, panels: null, scroll: null, draft: '', locale: null, cameras: {} };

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
  const tabs = parsed(JSON.stringify(saved.tabs ?? null));

  return {
    v: WORK_VERSION,
    tabs,
    layout: layoutOf(saved.layout) ?? (tabs && fromSplit(tabs.tabs.map((tab) => tab.id), tabs.active, text(saved.split))),
    bar: saved.bar ?? [],
    wide: saved.wide === true,
    chatWidth: finite(saved.chatWidth),
    chat: text(saved.chat),
    float: floatOf(saved.float ?? saved.chatFloat),
    wins: savedWindows(saved.wins ?? saved.chatWindows),
    panels: panelsOf(saved.panels ?? saved.pane ?? saved.chatPanels),
    scroll: finite(saved.scroll),
    draft: text(saved.draft) ?? '',
    locale: text(saved.locale),
    cameras: camerasOf(saved.cameras)
  };
}

export type SavedScene = { chatWindows?: SavedWindows | null; chatPanels?: Panels | null };

export const sceneOf = (work: WorkMemory | null, prefs: SavedScene | null): { wins: SavedWindows | null; panels: Panels | null; moved: boolean } => {
  const workWins = work?.wins ?? null;
  const workPanels = work?.panels ?? null;
  const prefsWins = prefs?.chatWindows ?? null;
  const prefsPanels = prefs?.chatPanels ?? null;

  return {
    wins: workWins ?? prefsWins,
    panels: workPanels ?? prefsPanels,
    moved: (workWins === null && prefsWins !== null) || (workPanels === null && prefsPanels !== null)
  };
};

export const draftOf = (work: WorkMemory | null, chat: string | null): string => (work && (work.chat === null || chat === null || work.chat === chat) ? work.draft : '');

export const withDraft = (raw: unknown, draft: string): WorkMemory => ({ ...(workOf(raw) ?? EMPTY_WORK), draft });
