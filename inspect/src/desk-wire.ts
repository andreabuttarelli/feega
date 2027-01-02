import { DeskAct, type DeskState } from './webview/project-menu';

export enum DeskWire {
  Watch = 'desk-watch',
  State = 'desk-state',
  Act = 'desk-act',
  Linked = 'desk-linked'
}

export type RemoteAct = { act: DeskAct; key?: string; chat?: string };

export type PackedDesk = { desk: DeskState; icons: string[] };

const REMOTE_ACTS: ReadonlySet<unknown> = new Set([DeskAct.ChatRail, DeskAct.FilterAll, DeskAct.FilterOnly, DeskAct.FilterToggle, DeskAct.FilterNamed, DeskAct.FilterSave, DeskAct.FilterRename, DeskAct.FilterDelete, DeskAct.FilterRestore]);
const SAID_MAX = 10_000;
const LINE = 'feega-desk-act ';

export const takesRemote = (act: DeskAct): boolean => REMOTE_ACTS.has(act);

const said = (value: unknown): value is string | undefined => value === undefined || (typeof value === 'string' && value.length <= SAID_MAX);

export const remoteAct = ({ act, key, chat }: { act?: unknown; key?: unknown; chat?: unknown }): RemoteAct | null => {
  if (!REMOTE_ACTS.has(act) || !said(key) || !said(chat)) {
    return null;
  }

  return { act: act as DeskAct, ...(key !== undefined && { key }), ...(chat !== undefined && { chat }) };
};

export const deskActLine = (ask: RemoteAct): string => `${LINE}${JSON.stringify(ask)}`;

export const deskActIn = (line: string): RemoteAct | null => {
  if (!line.startsWith(LINE)) {
    return null;
  }
  try {
    return remoteAct(JSON.parse(line.slice(LINE.length)));
  } catch {
    return null;
  }
};

const NO_ICON = -1;

export const packDesk = (state: DeskState): PackedDesk => {
  const icons: string[] = [];
  const place = (icon: string | null): string | null => {
    if (icon === null) {
      return null;
    }
    const known = icons.indexOf(icon);

    return String(known === NO_ICON ? icons.push(icon) - 1 : known);
  };

  return { desk: { ...state, projects: state.projects.map((row) => ({ ...row, icon: place(row.icon) })), chats: state.chats.map((row) => ({ ...row, icon: place(row.icon) })) }, icons };
};

export const unpackDesk = ({ desk, icons }: PackedDesk): DeskState => {
  const icon = (at: string | null): string | null => (at === null ? null : (icons[Number(at)] ?? null));

  return { ...desk, projects: desk.projects.map((row) => ({ ...row, icon: icon(row.icon) })), chats: desk.chats.map((row) => ({ ...row, icon: icon(row.icon) })) };
};
