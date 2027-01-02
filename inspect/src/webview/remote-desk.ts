import { APP_FLAG, DESK_HEAR, WebKind } from '../../../packages/app-bridge/src/bridge';
import { DeskWire, takesRemote, unpackDesk, type PackedDesk } from '../desk-wire';
import { AiState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { ChatState, type DeskAct, type DeskState } from './project-menu';
import type { Link } from './embedder';

export type Native = { say: (text: string) => void; on: (handle: (text: string) => void) => void };

export type Kept = { read: () => string | null; write: (text: string) => void };

type Heard = { kind?: unknown } & Partial<PackedDesk> & { here?: string };

const AWAY_PREFIX = /away:[0-9a-f]{16}:/g;
const KEPT_KEY = 'feega.desk.last';
const ALSO_CARRIED = new Set<string>([ToHost.FeegoFaceSet, ToHost.SwipesList, ToHost.SwipesRun, ToHost.SwipesReply, ToHost.InboxMark]);
const ALSO_HEARD = new Set<string>(['message-refused', 'subagents', ToView.Swipes, ToView.SwipesOutcome]);

const writable = (message: Heard & { state?: unknown }) => (message.kind === ToView.AiChat && message.state === AiState.Idle ? { ...message, state: AiState.Ready } : message);

const carried = (kind: string): boolean => kind.startsWith('ai-') || ALSO_CARRIED.has(kind);

const rawIds = (text: string | undefined): string | undefined => text?.replace(AWAY_PREFIX, '');

const localIds = (state: DeskState, here: string): DeskState => {
  const shown = new Map<string, string>();
  const served = new Set(state.chats.filter((row) => row.projectKey === here).map((row) => row.project));
  const chats = state.chats.map((row) => {
    const chat = !row.projectKey || row.projectKey === here ? row.chat : `away:${row.projectKey}:${row.chat}`;
    shown.set(row.chat, chat);

    return { ...row, chat };
  });
  const id = (raw: string) => shown.get(raw) ?? raw;
  const rail = state.chatRail && { pins: state.chatRail.pins.map(id), groups: state.chatRail.groups.map((group) => ({ ...group, chats: group.chats.map(id) })) };

  return { ...state, chats, projects: state.projects.map((project) => ({ ...project, current: served.has(project.key) })), ...(rail && { chatRail: rail }) };
};

const resting = (state: DeskState): DeskState => ({ ...state, chats: state.chats.map((row) => ({ ...row, state: ChatState.Idle })), projects: state.projects.map((row) => ({ ...row, working: false, waiting: 0 })) });

const parsed = (text: string | null): Heard | null => {
  try {
    return text ? (JSON.parse(text) as Heard) : null;
  } catch {
    return null;
  }
};

const drawnFrom = (message: Heard | null): DeskState | null => (message?.desk && message.icons ? localIds(unpackDesk({ desk: message.desk, icons: message.icons }), message.here ?? '') : null);

export function remoteDeskOf(native: Native, kept: Kept) {
  const heard: ((message: ViewMessage) => void)[] = [];
  const linked: (() => void)[] = [];
  let draw: (state: DeskState) => void = () => undefined;

  const say = (message: object) => native.say(JSON.stringify(message));

  const subscribe = () => {
    say({ kind: DeskWire.Watch });
    say({ kind: ToHost.AiList });
    say({ kind: ToHost.SwipesList });
  };

  const HEARS: Record<string, (message: Heard, text: string) => void> = {
    [DeskWire.State]: (message, text) => {
      const state = drawnFrom(message);
      if (!state) {
        return;
      }
      kept.write(text);
      draw(state);
    },
    [DeskWire.Linked]: () => {
      subscribe();
      linked.forEach((handle) => handle());
    }
  };

  native.on((text) => {
    const message = parsed(text);
    const kind = String(message?.kind);
    if (!message) {
      return;
    }
    if (Object.hasOwn(HEARS, kind)) {
      HEARS[kind](message, text);
      return;
    }
    if (carried(kind) || ALSO_HEARD.has(kind)) {
      const shown = writable(message);
      heard.forEach((handle) => handle(shown as ViewMessage));
    }
  });

  const link: Link = {
    send: (message: HostMessage) => void (carried(message.kind) && say(message)),
    listen: (handle) => void heard.push(handle)
  };

  return {
    link,
    watch: (handle: (state: DeskState) => void) => {
      draw = handle;
      const last = drawnFrom(parsed(kept.read()));
      last && draw(resting(last));
      subscribe();
    },
    onLink: (handle: () => void) => void linked.push(handle),
    takes: takesRemote,
    act: (act: DeskAct, key?: string, chat?: string) => say({ kind: DeskWire.Act, act, key: rawIds(key), chat: rawIds(chat) })
  };
}

type Inside = { [APP_FLAG]?: { desk?: boolean }; ReactNativeWebView?: { postMessage: (text: string) => void } } & { [DESK_HEAR]?: (text: string) => void };

const keptHere: Kept = {
  read: () => {
    try {
      return localStorage.getItem(KEPT_KEY);
    } catch {
      return null;
    }
  },
  write: (text) => {
    try {
      localStorage.setItem(KEPT_KEY, text);
    } catch {
      return;
    }
  }
};

const appWindow = (): Inside => (typeof window === 'undefined' ? {} : (window as unknown as Inside));

const nativeOf = (inside: Inside): Native | null => {
  const native = inside.ReactNativeWebView;
  if (!native || !inside[APP_FLAG]?.desk) {
    return null;
  }

  return { say: (text) => native.postMessage(JSON.stringify({ type: WebKind.DeskSay, text })), on: (handle) => void (inside[DESK_HEAR] = handle) };
};

const found = nativeOf(appWindow());

found && (document.documentElement.dataset.line = '');

export const remoteDesk = found ? remoteDeskOf(found, keptHere) : null;
