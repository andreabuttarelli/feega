export enum PushKind {
  Answer = 'answer',
  Finished = 'finished',
  Proposal = 'proposal'
}

export enum PhoneOutcome {
  Sent = 'sent',
  NoDevices = 'no_devices',
  Muted = 'muted',
  Viewing = 'viewing',
  Limited = 'limited',
  Unavailable = 'unavailable'
}

export type PushEvent = { kind: PushKind; agent: string; chat?: string; title?: string; proposal?: string };

export type PushSettings = { answers: boolean; finished: boolean; proposals: boolean; hideTitle: boolean };

export type PushData = { v: number; kind: PushKind | 'group'; link: string; chat?: string; proposal?: string; count: number };

export type PushMessage = { title: string; body: string; channelId: string; data: PushData };

export const DEFAULT_SETTINGS: PushSettings = { answers: true, finished: true, proposals: true, hideTitle: false };

export const MAX_EVENTS = 20;
export const FIELD_MAX_CHARS = 60;
export const GROUP_TITLE = 'Feega';

const CONTRACT_VERSION = 1;
const SCHEME = 'feega-mobile://';
const CONTROL = /[\u0000-\u001f\u007f]+/g;
const SECRET_LOOKING = [/\b(sk|pk|ghp|gho|xox[a-z]|AKIA|feega)[-_][A-Za-z0-9]{8,}/, /[A-Za-z0-9+/_-]{32,}/, /\b(password|passwd|secret|token|api[_-]?key)\s*[:=]/i, /[{};`<>]|=>|\bfunction\b|\bconst\b|\breturn\b/];

type KindRow = { setting: keyof PushSettings; channel: string; plain: string; titled: string; counted: string };

const KINDS: Record<PushKind, KindRow> = {
  [PushKind.Answer]: { setting: 'answers', channel: 'answers', plain: 'Needs your answer', titled: 'Needs your answer in "%"', counted: 'need your answer' },
  [PushKind.Finished]: { setting: 'finished', channel: 'finished', plain: 'Finished', titled: 'Finished "%"', counted: 'finished' },
  [PushKind.Proposal]: { setting: 'proposals', channel: 'proposals', plain: 'New proposal ready', titled: 'New proposal ready', counted: 'proposals ready' }
};

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const clean = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null;
  }

  const text = value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, FIELD_MAX_CHARS).trim();

  return text || null;
};

const safeTitle = (value: unknown): string | undefined => {
  const text = clean(value);

  return text && !SECRET_LOOKING.some((pattern) => pattern.test(text)) ? text : undefined;
};

const eventOf = (raw: unknown): PushEvent | null => {
  if (!isRecord(raw) || !Object.values(PushKind).includes(raw.kind as PushKind)) {
    return null;
  }

  const kind = raw.kind as PushKind;
  const agent = clean(raw.agent);
  const target = clean(kind === PushKind.Proposal ? raw.proposal : raw.chat);
  if (!agent || !target) {
    return null;
  }
  if (kind === PushKind.Proposal) {
    return { kind, agent, proposal: target };
  }

  const title = safeTitle(raw.title);

  return title ? { kind, agent, chat: target, title } : { kind, agent, chat: target };
};

export function parseEvents(raw: unknown): PushEvent[] | null {
  const list = isRecord(raw) && Array.isArray(raw.events) ? raw.events : null;
  if (!list || list.length === 0 || list.length > MAX_EVENTS) {
    return null;
  }

  const events = list.map(eventOf);

  return events.every((event): event is PushEvent => event !== null) ? events : null;
}

export function parseSettings(raw: unknown): Partial<PushSettings> | null {
  if (!isRecord(raw) || !Object.keys(raw).every((key) => SETTING_KEYS.includes(key)) || !Object.values(raw).every((value) => typeof value === 'boolean')) {
    return null;
  }

  return raw as Partial<PushSettings>;
}

export const settingOf = (kind: PushKind): keyof PushSettings => KINDS[kind].setting;

const keyOf = (event: PushEvent): string => `${event.kind}\n${event.chat ?? event.proposal}`;

const distinct = (events: PushEvent[]): PushEvent[] => [...new Map(events.map((event) => [keyOf(event), event])).values()];

const threadLink = (chat: string): string => `${SCHEME}thread/${encodeURIComponent(chat)}`;

const linkOf = (events: PushEvent[]): string => {
  const chats = new Set(events.filter((event) => event.chat).map((event) => event.chat));
  if (events.every((event) => event.kind === PushKind.Proposal)) {
    return events.length === 1 ? `${SCHEME}swipes?focus=${encodeURIComponent(events[0].proposal!)}` : `${SCHEME}swipes`;
  }

  return chats.size === 1 && events.every((event) => event.chat) ? threadLink([...chats][0]!) : SCHEME;
};

const single = (event: PushEvent, settings: PushSettings): PushMessage => {
  const row = KINDS[event.kind];
  const body = event.title && !settings.hideTitle ? row.titled.replace('%', event.title) : row.plain;
  const data: PushData = { v: CONTRACT_VERSION, kind: event.kind, link: linkOf([event]), count: 1 };

  return { title: event.agent, body, channelId: row.channel, data: event.chat ? { ...data, chat: event.chat } : { ...data, proposal: event.proposal } };
};

const countsOf = (events: PushEvent[]): string =>
  Object.values(PushKind)
    .map((kind) => ({ kind, total: events.filter((event) => event.kind === kind).length }))
    .filter(({ total }) => total > 0)
    .map(({ kind, total }) => `${total} ${KINDS[kind].counted}`)
    .join(', ');

export function compose(events: PushEvent[], settings: PushSettings): PushMessage | null {
  const wanted = distinct(events.filter((event) => settings[KINDS[event.kind].setting]));
  if (wanted.length === 0) {
    return null;
  }
  if (wanted.length === 1) {
    return single(wanted[0]!, settings);
  }

  const agents = new Set(wanted.map((event) => event.agent));

  return {
    title: agents.size === 1 ? wanted[0]!.agent : GROUP_TITLE,
    body: countsOf(wanted),
    channelId: KINDS[wanted[0]!.kind].channel,
    data: { v: CONTRACT_VERSION, kind: 'group', link: linkOf(wanted), count: wanted.length }
  };
}
