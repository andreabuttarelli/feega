import type { FeegoLook } from '../../../packages/faces/src';
import type { ChatSide, Drop } from '../view-places';

export enum ShowAction {
  Open = 'open',
  Focus = 'focus',
  Side = 'side',
  Element = 'element',
  Device = 'device',
  Theme = 'theme',
  Language = 'language',
  Play = 'play',
  Stop = 'stop',
  Panel = 'panel',
  Chat = 'chat',
  Place = 'place',
  Separate = 'separate',
  Bar = 'bar',
  Close = 'close',
  Present = 'present',
  Now = 'now'
}

export enum ShowKind {
  Page = 'page',
  Board = 'board',
  View = 'view',
  Table = 'table',
  Flow = 'flow',
  DesignSystem = 'design-system',
  Changes = 'changes',
  Document = 'document',
  Compare = 'compare'
}

export enum ElementMode {
  Select = 'select',
  Outline = 'outline'
}

export enum PanelMode {
  Docked = 'docked',
  Overlay = 'overlay'
}

export enum ShowSource {
  Feego = 'feega',
  Outside = 'outside'
}

export type ShowStep = {
  action: ShowAction;
  kind?: ShowKind;
  target?: string;
  frame?: string;
  language?: string;
  route?: string;
  selector?: string;
  mode?: ElementMode | PanelMode;
  x?: number;
  y?: number;
  value?: string;
  on?: boolean;
  label?: string;
  where?: Drop;
  beside?: string;
  share?: number;
  bar?: unknown;
};

export enum Seen {
  Shown = 'shown',
  OutOfSight = 'out-of-sight'
}

export type Reached = { seen: Seen; undo: (() => void) | null };

export enum Outcome {
  Done = 'done',
  Offered = 'offered',
  NotPossible = 'not-possible'
}

export type StepResult = { action: ShowAction; outcome: Outcome; note?: string; path?: string };

export type ShowRequest = { id: string; steps: ShowStep[]; why: string; source: ShowSource; askedAgoMs: number | null; chat?: string; name?: string; face?: FeegoLook };

export type Who = { source: ShowSource; askedAgoMs: number | null; name?: string; face?: FeegoLook };

export type SeenView = { tab: string; share: number; live: boolean };

export type SeenGroup = { id: string; columns: { share: number; views: SeenView[] }[] };

export type SeenLayout = { chat: ChatSide; open: string; groups: SeenGroup[]; oneAtATime: boolean };

export type Seeing = {
  tabs: { id: string; kind: string; title: string; mine: boolean }[];
  active: string;
  layout: SeenLayout;
  bar: { id: string }[];
  page: string | null;
  device: string | null;
  theme: string | null;
  language: string | null;
  selection: string | null;
  busy: boolean;
};

export const MAX_STEPS = 8;

const ACTIONS = new Set<string>(Object.values(ShowAction));

export function parseSteps(raw: string | null): ShowStep[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(list)) {
      return [];
    }

    return list.filter((one): one is ShowStep => typeof one === 'object' && one !== null && ACTIONS.has(String((one as ShowStep).action))).slice(0, MAX_STEPS);
  } catch {
    return [];
  }
}

export function requestOf(query: URLSearchParams, id: string, who: Who): ShowRequest {
  return { id, steps: parseSteps(query.get('steps')), why: (query.get('why') ?? '').slice(0, 120), chat: query.get('chat') ?? undefined, ...who };
}
