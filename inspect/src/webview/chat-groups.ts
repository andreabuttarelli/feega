import { ChatState } from './project-menu';
import { SceneRowKind, titleOf, type GroupSceneRow, type SceneChat, type SingleSceneRow } from './scene-rows';

export type ChatGroup = { id: string; name: string | null; chats: string[]; open?: true };

export type ChatRail = { groups: ChatGroup[]; pins: string[] };

export enum ChatRailOp {
  Put = 'put',
  Join = 'join',
  TakeOut = 'take-out',
  Reorder = 'reorder',
  Rename = 'rename',
  Unfold = 'unfold',
  Fold = 'fold',
  Ungroup = 'ungroup',
  Pin = 'pin',
  Unpin = 'unpin',
  ReorderPins = 'reorder-pins',
  Forget = 'forget'
}

export type ChatRailChange =
  | { op: ChatRailOp.Put; chat: string; group: string; at?: number }
  | { op: ChatRailOp.Join; chat: string; target: string }
  | { op: ChatRailOp.TakeOut; chat: string }
  | { op: ChatRailOp.Reorder; group: string; chat: string; at: number }
  | { op: ChatRailOp.Rename; group: string; name: string | null }
  | { op: ChatRailOp.Ungroup; group: string }
  | { op: ChatRailOp.Unfold | ChatRailOp.Fold; group: string }
  | { op: ChatRailOp.Pin; id: string; at?: number }
  | { op: ChatRailOp.Unpin; id: string }
  | { op: ChatRailOp.ReorderPins; id: string; at: number }
  | { op: ChatRailOp.Forget; chats: string[] };

export type RailGroupRow<T extends SceneChat> = GroupSceneRow<T> & { groupId: string; name: string | null; order: number };

export type RailRow<T extends SceneChat> = SingleSceneRow<T> | RailGroupRow<T>;

export type RailRows<T extends SceneChat> = { pinned: RailRow<T>[]; rest: RailRow<T>[] };

export const GROUP_NAME_MAX = 40;
export const RECENT_DAYS = 7;
export const RECENT_MS = RECENT_DAYS * 24 * 60 * 60 * 1000;
const MAX_FACES = 3;

export const emptyRail = (): ChatRail => ({ groups: [], pins: [] });

const textOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

const nameOf = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null;
  }
  const clean = value.trim().slice(0, GROUP_NAME_MAX);

  return clean ? clean : null;
};

const listOf = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return [...new Set(value.filter((one): one is string => typeof one === 'string' && one.trim() !== ''))];
};

const strictIds = (value: unknown): string[] | null => {
  if (!Array.isArray(value)) {
    return null;
  }
  const ids = value.map(textOf);
  if (ids.some((one) => one === null)) {
    return null;
  }

  return [...new Set(ids as string[])];
};

const indexOf = (value: unknown): number | undefined | null => {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  return Math.trunc(value);
};

export const cleanRail = (value: unknown): ChatRail => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return emptyRail();
  }
  const raw = value as { groups?: unknown; pins?: unknown };
  const rawGroups = Array.isArray(raw.groups) ? raw.groups : [];
  const seenIds = new Set<string>();
  const parsed: ChatGroup[] = [];
  const dissolved = new Map<string, string>();

  for (const entry of rawGroups) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      continue;
    }
    const item = entry as { id?: unknown; name?: unknown; chats?: unknown; open?: unknown };
    const id = textOf(item.id);
    if (!id || seenIds.has(id)) {
      continue;
    }
    seenIds.add(id);
    const chats = listOf(item.chats);
    if (chats.length < 2) {
      if (chats.length === 1) {
        dissolved.set(id, chats[0]!);
      }
      continue;
    }
    parsed.push({ id, name: nameOf(item.name), chats, ...(item.open === true && { open: true }) });
  }

  const seenChats = new Set<string>();
  const groups: ChatGroup[] = [];

  for (const item of parsed) {
    const chats = item.chats.filter((one) => !seenChats.has(one));
    if (chats.length < 2) {
      if (chats.length === 1) {
        dissolved.set(item.id, chats[0]!);
      }
      continue;
    }
    chats.forEach((one) => seenChats.add(one));
    groups.push({ ...item, chats });
  }

  const groupIds = new Set(groups.map((one) => one.id));
  const pins: string[] = [];

  for (const pin of listOf(raw.pins)) {
    const next = groupIds.has(pin) ? pin : dissolved.get(pin) ?? pin;
    if (!groupIds.has(next) && seenChats.has(next)) {
      continue;
    }
    if (!pins.includes(next)) {
      pins.push(next);
    }
  }

  return { groups, pins };
};

const sameRail = (a: ChatRail, b: ChatRail): boolean => JSON.stringify(a) === JSON.stringify(b);

const spotOf = (at: number | undefined, length: number): number => {
  if (at === undefined) {
    return length;
  }

  return Math.min(Math.max(Math.trunc(at), 0), length);
};

const moveItem = <T>(items: T[], from: number, at: number): boolean => {
  const spot = Math.min(Math.max(Math.trunc(at), 0), items.length - 1);
  if (spot === from) {
    return false;
  }
  const [item] = items.splice(from, 1);
  items.splice(spot, 0, item!);

  return true;
};

const replacePin = (state: ChatRail, from: string, to: string | null): void => {
  const at = state.pins.indexOf(from);
  if (at < 0) {
    return;
  }
  if (to === null) {
    state.pins.splice(at, 1);
    return;
  }
  state.pins[at] = to;
  state.pins = [...new Set(state.pins)];
};

const removeFromGroups = (state: ChatRail, chat: string): void => {
  const at = state.groups.findIndex((one) => one.chats.includes(chat));
  if (at < 0) {
    return;
  }
  const found = state.groups[at]!;
  found.chats = found.chats.filter((one) => one !== chat);
  if (found.chats.length >= 2) {
    return;
  }
  state.groups.splice(at, 1);
  if (state.pins.includes(found.id)) {
    replacePin(state, found.id, found.chats[0] ?? null);
  }
};

const dropPin = (state: ChatRail, id: string): void => {
  state.pins = state.pins.filter((one) => one !== id);
};

export const applyChatRail = (rail: ChatRail | null | undefined, change: ChatRailChange, newId: () => string): ChatRail | null => {
  const start = rail ? cleanRail(rail) : emptyRail();
  const state: ChatRail = { groups: start.groups.map((one) => ({ ...one, chats: [...one.chats] })), pins: [...start.pins] };
  const done = (): ChatRail | null => (sameRail(start, state) ? null : state);

  if (change.op === ChatRailOp.Put) {
    if (!change.chat || !change.group || change.chat === change.group) {
      return null;
    }
    const target = state.groups.findIndex((one) => one.id === change.group);
    if (target < 0) {
      return null;
    }
    const current = state.groups.findIndex((one) => one.chats.includes(change.chat));
    if (current === target) {
      const group = state.groups[target]!;
      dropPin(state, change.chat);
      if (change.at !== undefined) {
        moveItem(group.chats, group.chats.indexOf(change.chat), change.at);
      }

      return done();
    }
    if (current >= 0) {
      removeFromGroups(state, change.chat);
    }
    const group = state.groups.find((one) => one.id === change.group);
    if (!group) {
      return null;
    }
    group.chats.splice(spotOf(change.at, group.chats.length), 0, change.chat);
    dropPin(state, change.chat);

    return done();
  }

  if (change.op === ChatRailOp.Join) {
    if (!change.chat || !change.target || change.chat === change.target) {
      return null;
    }
    const targetGroup = state.groups.find((one) => one.chats.includes(change.target));
    if (targetGroup) {
      if (targetGroup.chats.includes(change.chat)) {
        return null;
      }
      if (state.groups.some((one) => one.chats.includes(change.chat))) {
        removeFromGroups(state, change.chat);
      }
      state.groups.find((one) => one.chats.includes(change.target))!.chats.push(change.chat);
      dropPin(state, change.chat);

      return done();
    }
    if (state.groups.some((one) => one.chats.includes(change.chat))) {
      removeFromGroups(state, change.chat);
    }
    dropPin(state, change.chat);
    let id = newId();
    while (state.groups.some((one) => one.id === id)) {
      id = newId();
    }
    state.groups.push({ id, name: null, chats: [change.target, change.chat] });
    if (state.pins.includes(change.target)) {
      replacePin(state, change.target, id);
    }

    return done();
  }

  if (change.op === ChatRailOp.TakeOut) {
    if (!change.chat || !state.groups.some((one) => one.chats.includes(change.chat))) {
      return null;
    }
    removeFromGroups(state, change.chat);

    return done();
  }

  if (change.op === ChatRailOp.Reorder) {
    const group = state.groups.find((one) => one.id === change.group);
    if (!group) {
      return null;
    }
    const from = group.chats.indexOf(change.chat);
    if (from < 0 || !moveItem(group.chats, from, change.at)) {
      return null;
    }

    return done();
  }

  if (change.op === ChatRailOp.Rename) {
    const group = state.groups.find((one) => one.id === change.group);
    if (!group) {
      return null;
    }
    const name = nameOf(change.name);
    if (group.name === name) {
      return null;
    }
    group.name = name;

    return done();
  }

  if (change.op === ChatRailOp.Unfold || change.op === ChatRailOp.Fold) {
    const group = state.groups.find((one) => one.id === change.group);
    if (!group) {
      return null;
    }
    delete group.open;
    change.op === ChatRailOp.Unfold && (group.open = true);

    return done();
  }

  if (change.op === ChatRailOp.Ungroup) {
    const at = state.groups.findIndex((one) => one.id === change.group);
    if (at < 0) {
      return null;
    }
    const [group] = state.groups.splice(at, 1);
    dropPin(state, group!.id);

    return done();
  }

  if (change.op === ChatRailOp.Pin) {
    if (!change.id) {
      return null;
    }
    const at = state.pins.indexOf(change.id);
    if (at >= 0) {
      if (change.at === undefined || !moveItem(state.pins, at, change.at)) {
        return null;
      }

      return done();
    }
    const isGroup = state.groups.some((one) => one.id === change.id);
    if (!isGroup && state.groups.some((one) => one.chats.includes(change.id))) {
      return null;
    }
    state.pins.splice(spotOf(change.at, state.pins.length), 0, change.id);

    return done();
  }

  if (change.op === ChatRailOp.Unpin) {
    const at = state.pins.indexOf(change.id);
    if (at < 0) {
      return null;
    }
    state.pins.splice(at, 1);

    return done();
  }

  if (change.op === ChatRailOp.ReorderPins) {
    const at = state.pins.indexOf(change.id);
    if (at < 0 || !moveItem(state.pins, at, change.at)) {
      return null;
    }

    return done();
  }

  if (change.op === ChatRailOp.Forget) {
    const chats = [...new Set(change.chats)];
    if (chats.length === 0) {
      return null;
    }
    for (const chat of chats) {
      removeFromGroups(state, chat);
      dropPin(state, chat);
    }

    return done();
  }

  return null;
};

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const railChangeOf = (value: unknown): ChatRailChange | null => {
  const input = typeof value === 'string' ? parseJson(value) : value;
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }
  const raw = input as Record<string, unknown>;
  const at = indexOf(raw.at);

  if (raw.op === ChatRailOp.Put) {
    const chat = textOf(raw.chat);
    const group = textOf(raw.group);
    if (!chat || !group || at === null) {
      return null;
    }

    return at === undefined ? { op: ChatRailOp.Put, chat, group } : { op: ChatRailOp.Put, chat, group, at };
  }
  if (raw.op === ChatRailOp.Join) {
    const chat = textOf(raw.chat);
    const target = textOf(raw.target);

    return chat && target ? { op: ChatRailOp.Join, chat, target } : null;
  }
  if (raw.op === ChatRailOp.TakeOut) {
    const chat = textOf(raw.chat);

    return chat ? { op: ChatRailOp.TakeOut, chat } : null;
  }
  if (raw.op === ChatRailOp.Reorder) {
    const group = textOf(raw.group);
    const chat = textOf(raw.chat);
    if (!group || !chat || at === undefined || at === null) {
      return null;
    }

    return { op: ChatRailOp.Reorder, group, chat, at };
  }
  if (raw.op === ChatRailOp.Unfold || raw.op === ChatRailOp.Fold) {
    const group = textOf(raw.group);

    return group ? { op: raw.op, group } : null;
  }
  if (raw.op === ChatRailOp.Rename) {
    const group = textOf(raw.group);
    if (!group || !('name' in raw) || (raw.name !== null && typeof raw.name !== 'string')) {
      return null;
    }

    return { op: ChatRailOp.Rename, group, name: raw.name };
  }
  if (raw.op === ChatRailOp.Ungroup) {
    const group = textOf(raw.group);

    return group ? { op: ChatRailOp.Ungroup, group } : null;
  }
  if (raw.op === ChatRailOp.Pin) {
    const id = textOf(raw.id);
    if (!id || at === null) {
      return null;
    }

    return at === undefined ? { op: ChatRailOp.Pin, id } : { op: ChatRailOp.Pin, id, at };
  }
  if (raw.op === ChatRailOp.Unpin) {
    const id = textOf(raw.id);

    return id ? { op: ChatRailOp.Unpin, id } : null;
  }
  if (raw.op === ChatRailOp.ReorderPins) {
    const id = textOf(raw.id);
    if (!id || at === undefined || at === null) {
      return null;
    }

    return { op: ChatRailOp.ReorderPins, id, at };
  }
  if (raw.op === ChatRailOp.Forget) {
    const chats = strictIds(raw.chats);

    return chats && chats.length > 0 ? { op: ChatRailOp.Forget, chats } : null;
  }

  return null;
};

export const railOfScenes = (scenes: readonly string[][], newId: () => string): ChatRail =>
  cleanRail({ groups: scenes.filter((chats) => chats.length > 1).map((chats) => ({ id: newId(), name: null, chats })), pins: [] });

const stateOf = (chats: readonly SceneChat[]): ChatState => {
  if (chats.some((chat) => chat.state === ChatState.Waiting)) {
    return ChatState.Waiting;
  }
  if (chats.some((chat) => chat.state === ChatState.Working)) {
    return ChatState.Working;
  }

  return ChatState.Idle;
};

const newestOf = <T extends SceneChat>(chats: readonly T[]): T => chats.reduce((best, chat) => (chat.updatedAt > best.updatedAt ? chat : best));

const leadOf = <T extends SceneChat>(chats: readonly T[], currentChat?: string | null, currentProject?: string): T => {
  if (currentChat) {
    const current = chats.find((chat) => chat.chat === currentChat && (!currentProject || chat.project === currentProject));
    if (current) {
      return current;
    }
  }

  return newestOf(chats);
};

const groupRow = <T extends SceneChat>(group: ChatGroup, order: number, members: readonly T[], currentChat?: string | null, currentProject?: string): RailGroupRow<T> => {
  const lead = leadOf(members, currentChat, currentProject);
  const title = group.name ?? members.map(titleOf).join(', ');

  return {
    kind: SceneRowKind.Scene,
    project: members[0]!.project,
    chats: [...members],
    lead,
    title,
    updatedAt: Math.max(...members.map((one) => one.updatedAt)),
    state: stateOf(members),
    faces: members.slice(0, MAX_FACES),
    extra: Math.max(0, members.length - MAX_FACES),
    groupId: group.id,
    name: group.name,
    order
  };
};

export function railRows<T extends SceneChat>(chats: readonly T[], rail: ChatRail | null | undefined, currentChat?: string | null, currentProject?: string): RailRows<T> {
  const clean = cleanRail(rail ?? emptyRail());
  const byId = new Map<string, T>();
  for (const chat of chats) {
    if (!byId.has(chat.chat)) {
      byId.set(chat.chat, chat);
    }
  }
  const groupOf = new Map<string, ChatGroup>();
  const groupOrder = new Map<string, number>();
  const rows = new Map<string, RailGroupRow<T>>();

  clean.groups.forEach((group, order) => {
    groupOrder.set(group.id, order);
    group.chats.forEach((chat) => groupOf.set(chat, group));
    const members = group.chats.map((id) => byId.get(id)).filter((one): one is T => one !== undefined);
    if (members.length > 0) {
      rows.set(group.id, groupRow(group, order, members, currentChat, currentProject));
    }
  });

  const pinned: RailRow<T>[] = [];
  const rest: RailRow<T>[] = [];
  const shownGroups = new Set<string>();
  const shownChats = new Set<string>();

  for (const pin of clean.pins) {
    if (groupOrder.has(pin)) {
      const row = rows.get(pin);
      if (row && !shownGroups.has(pin)) {
        shownGroups.add(pin);
        pinned.push(row);
      }
      continue;
    }
    const chat = byId.get(pin);
    if (!chat || shownChats.has(pin) || groupOf.has(pin)) {
      continue;
    }
    shownChats.add(pin);
    pinned.push({ kind: SceneRowKind.Chat, chat });
  }

  for (const chat of chats) {
    const group = groupOf.get(chat.chat);
    if (group) {
      if (shownGroups.has(group.id)) {
        continue;
      }
      const row = rows.get(group.id);
      if (row) {
        shownGroups.add(group.id);
        rest.push(row);
      }
      continue;
    }
    if (shownChats.has(chat.chat)) {
      continue;
    }
    shownChats.add(chat.chat);
    rest.push({ kind: SceneRowKind.Chat, chat });
  }

  return { pinned, rest };
}

const liveChat = (chat: SceneChat): boolean => chat.state === ChatState.Working || chat.state === ChatState.Waiting;

const currentChatOf = (chat: SceneChat, currentChat?: string | null, currentProject?: string): boolean => !!currentChat && chat.chat === currentChat && (!currentProject || chat.project === currentProject);

export const recentChat = (chat: SceneChat, now: number, currentChat?: string | null, currentProject?: string): boolean => liveChat(chat) || currentChatOf(chat, currentChat, currentProject) || now - chat.updatedAt <= RECENT_MS;

export const recentRow = <T extends SceneChat>(row: RailRow<T>, now: number, currentChat?: string | null, currentProject?: string): boolean => {
  if (row.kind === SceneRowKind.Chat) {
    return recentChat(row.chat, now, currentChat, currentProject);
  }

  return row.state !== ChatState.Idle || row.chats.some((chat) => currentChatOf(chat, currentChat, currentProject)) || now - row.updatedAt <= RECENT_MS;
};

export const splitRecent = <T extends SceneChat>(rows: readonly RailRow<T>[], now: number, currentChat?: string | null, currentProject?: string): { recent: RailRow<T>[]; older: RailRow<T>[] } => {
  const recent: RailRow<T>[] = [];
  const older: RailRow<T>[] = [];
  for (const row of rows) {
    (recentRow(row, now, currentChat, currentProject) ? recent : older).push(row);
  }

  return { recent, older };
};
