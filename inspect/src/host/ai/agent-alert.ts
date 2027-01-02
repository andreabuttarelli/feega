import { SettingKey, type Settings } from '../../settings';
import { AgentErrorClass, agentErrorClass } from './agent-error';
import { AgentEventKind, INTERRUPTED, type AgentEvent } from './agent-session';

export enum AlertKind {
  Finished = 'finished',
  Permission = 'permission'
}

export type Alert = { kind: AlertKind; chat: string; title: string; text: string; face?: string; agent?: string };

export const MAX_FACE_CHARS = 200_000;

const PNG_PREFIX = 'data:image/png;base64,';
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export function pngFace(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > MAX_FACE_CHARS || !value.startsWith(PNG_PREFIX)) {
    return undefined;
  }

  return BASE64.test(value.slice(PNG_PREFIX.length)) ? value : undefined;
}

export type AlertPort = {
  looking?: () => boolean;
  show: (alert: Alert) => Promise<boolean>;
  clear: (chat: string) => void;
};

export type AlertSink = { raise: (alert: Alert) => Promise<void>; clear: (chat: string) => void };

export type Subject = { agent: string; title: string; project: string; chat: string };

const SILENT = '';

const STOPS: Record<string, string> = {
  end_turn: 'finished',
  cancelled: SILENT,
  [INTERRUPTED]: SILENT,
  refusal: 'was refused',
  max_tokens: 'ran out of room',
  max_turn_requests: 'hit its turn limit'
};

const FALLBACK_STOP = 'finished';
const FAILED = 'stopped with an error';
const RATE_LIMITED = 'hit its usage limit';
const FALLBACK_TOOL = 'continue';
const PLACE_SEPARATOR = ' · ';
const SWITCH_PROVIDER = 'Switch provider to continue.';

const TOOLS: Record<string, string> = {
  read: 'read a file',
  edit: 'edit a file',
  delete: 'delete a file',
  move: 'move a file',
  search: 'search the project',
  execute: 'run a command',
  fetch: 'fetch a page',
  switch_mode: 'switch mode'
};

const SETTING_OF: Record<AlertKind, SettingKey> = {
  [AlertKind.Finished]: SettingKey.NotifyFinished,
  [AlertKind.Permission]: SettingKey.NotifyPermission
};

type Wording = { title: string; text: string };

type Row = { kind: AlertKind; words: (event: AgentEvent, subject: () => Subject) => Wording | null };

const placeOf = ({ agent, title, project }: Subject): string => [title === agent ? '' : title, project].filter(Boolean).join(PLACE_SEPARATOR);

function stopped(verb: string, subject: () => Subject): Wording | null {
  if (verb === SILENT) {
    return null;
  }
  const who = subject();

  return { title: `${who.agent} ${verb}`, text: placeOf(who) };
}

function failed(event: AgentEvent, subject: () => Subject): Wording | null {
  if (event.kind !== AgentEventKind.Failed || agentErrorClass(event.reason) !== AgentErrorClass.RateLimited) {
    return stopped(FAILED, subject);
  }
  const who = subject();

  return { title: `${who.agent} ${RATE_LIMITED}`, text: `${placeOf(who)}. ${SWITCH_PROVIDER}` };
}

function asked(event: AgentEvent, subject: () => Subject): Wording {
  const who = subject();
  const tool = event.kind === AgentEventKind.Permission ? TOOLS[event.tool.kind] : undefined;

  return { title: `${who.agent} needs permission to ${tool ?? FALLBACK_TOOL}`, text: placeOf(who) };
}

const ROWS: Partial<Record<AgentEventKind, Row>> = {
  [AgentEventKind.Done]: { kind: AlertKind.Finished, words: (event, subject) => stopped(event.kind === AgentEventKind.Done ? (STOPS[event.reason] ?? FALLBACK_STOP) : SILENT, subject) },
  [AgentEventKind.Failed]: { kind: AlertKind.Finished, words: failed },
  [AgentEventKind.Permission]: { kind: AlertKind.Permission, words: asked }
};

export function alertOf(event: AgentEvent, subject: () => Subject): Alert | null {
  const row = ROWS[event.kind];
  if (!row) {
    return null;
  }
  let who: Subject | null = null;
  const once = () => (who ??= subject());
  const words = row.words(event, once);

  return words && { kind: row.kind, chat: once().chat, agent: once().agent, ...words };
}

export type AlertsDeps = { port: AlertPort | undefined; settings: () => Settings; opened: (chat: string) => void };

export function alerts({ port, settings, opened }: AlertsDeps): AlertSink {
  const wanted = (kind: AlertKind) => settings()[SettingKey.Notifications] === true && settings()[SETTING_OF[kind]] === true;

  return {
    raise: async (alert) => {
      if (!port || !wanted(alert.kind) || port.looking?.()) {
        return;
      }
      if (await port.show(alert)) {
        opened(alert.chat);
      }
    },
    clear: (chat) => port?.clear(chat)
  };
}
