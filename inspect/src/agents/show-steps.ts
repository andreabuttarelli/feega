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
  Close = 'close',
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
  Compare = 'compare'
}

export enum ElementMode {
  Select = 'select',
  Outline = 'outline'
}

export enum ShowSource {
  Feego = 'feega',
  Outside = 'outside'
}

export type ShowStep = {
  action: ShowAction;
  kind?: ShowKind;
  target?: string;
  language?: string;
  route?: string;
  selector?: string;
  mode?: ElementMode;
  value?: string;
  on?: boolean;
  label?: string;
};

export type ShowRequest = { steps: ShowStep[]; why: string; source: ShowSource };

export type Seeing = {
  tabs: { id: string; kind: string; title: string; mine: boolean }[];
  active: string;
  beside: string | null;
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

export function requestOf(query: URLSearchParams): ShowRequest {
  return {
    steps: parseSteps(query.get('steps')),
    why: (query.get('why') ?? '').slice(0, 120),
    source: query.get('chat') ? ShowSource.Feego : ShowSource.Outside
  };
}
