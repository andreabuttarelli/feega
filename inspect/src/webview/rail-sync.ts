import { cleanRail, type ChatRail } from './chat-groups';

export type SyncedGroup = { id: string; name: string | null; chats: string[]; at: number; gone?: boolean };

export type SyncedPin = { id: string; at: number; gone?: boolean; order: number };

export type SyncedRail = { groups: SyncedGroup[]; pins: SyncedPin[] };

export const RAIL_MERGE = 'rail-merge';

const KEEP_GONE_MS = 30 * 24 * 60 * 60 * 1000;
const CLOCK_AHEAD_MS = 60_000;
const MAX_ITEMS = 10_000;
const MAX_TEXT = 500;

export const emptySynced = (): SyncedRail => ({ groups: [], pins: [] });

const clampAt = (at: number, now: number): number => {
  if (!Number.isFinite(at)) {
    return 0;
  }

  return at > now + CLOCK_AHEAD_MS ? now : at;
};

const isGone = (entry: { gone?: boolean }): boolean => entry.gone === true;

const expired = (at: number, now: number): boolean => now - at > KEEP_GONE_MS;

const sameChats = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((one, at) => one === b[at]);

const cleanText = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_TEXT) {
    return null;
  }

  return value;
};

const cleanName = (value: unknown): string | null | undefined => {
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string' || value.length > MAX_TEXT) {
    return undefined;
  }

  return value;
};

const groupOf = (raw: unknown): SyncedGroup | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const item = raw as Record<string, unknown>;
  const id = cleanText(item.id);
  const name = cleanName(item.name);
  const at = item.at;
  if (!id || name === undefined || typeof at !== 'number' || !Number.isFinite(at)) {
    return null;
  }
  if (!Array.isArray(item.chats) || item.chats.length > MAX_ITEMS) {
    return null;
  }
  if (item.gone !== undefined && typeof item.gone !== 'boolean') {
    return null;
  }
  const chats: string[] = [];
  for (const chat of item.chats) {
    const kept = cleanText(chat);
    if (!kept) {
      return null;
    }
    chats.push(kept);
  }

  return { id, name, chats, at, ...(item.gone === true && { gone: true }) };
};

const pinOf = (raw: unknown): SyncedPin | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const item = raw as Record<string, unknown>;
  const id = cleanText(item.id);
  const at = item.at;
  const order = item.order;
  if (!id || typeof at !== 'number' || !Number.isFinite(at)) {
    return null;
  }
  if (typeof order !== 'number' || !Number.isInteger(order) || order < 0) {
    return null;
  }
  if (item.gone !== undefined && typeof item.gone !== 'boolean') {
    return null;
  }

  return { id, at, order, ...(item.gone === true && { gone: true }) };
};

export const syncedOf = (value: unknown): SyncedRail | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const raw = value as { groups?: unknown; pins?: unknown };
  if (!Array.isArray(raw.groups) || !Array.isArray(raw.pins) || raw.groups.length > MAX_ITEMS || raw.pins.length > MAX_ITEMS) {
    return null;
  }
  const groups: SyncedGroup[] = [];
  const pins: SyncedPin[] = [];
  for (const entry of raw.groups) {
    const group = groupOf(entry);
    if (!group) {
      return null;
    }
    groups.push(group);
  }
  for (const entry of raw.pins) {
    const pin = pinOf(entry);
    if (!pin) {
      return null;
    }
    pins.push(pin);
  }

  return { groups, pins };
};

export const stamped = (before: SyncedRail | null, rail: ChatRail, at: number): SyncedRail => {
  const now = Date.now();
  const time = clampAt(at, now);
  const clean = cleanRail(rail);
  const oldGroups = new Map((before?.groups ?? []).map((one) => [one.id, one]));
  const liveGroups = new Set(clean.groups.map((one) => one.id));
  const groups: SyncedGroup[] = [];

  for (const group of clean.groups) {
    const old = oldGroups.get(group.id);
    if (old && !isGone(old) && old.name === group.name && sameChats(old.chats, group.chats)) {
      groups.push({ id: group.id, name: old.name, chats: [...old.chats], at: clampAt(old.at, now) });
      continue;
    }
    groups.push({ id: group.id, name: group.name, chats: [...group.chats], at: time });
  }
  for (const old of before?.groups ?? []) {
    if (liveGroups.has(old.id)) {
      continue;
    }
    if (isGone(old)) {
      const kept = clampAt(old.at, now);
      if (!expired(kept, now)) {
        groups.push({ ...old, chats: [...old.chats], at: kept, gone: true });
      }
      continue;
    }
    groups.push({ ...old, chats: [...old.chats], at: time, gone: true });
  }

  const oldPins = new Map((before?.pins ?? []).map((one) => [one.id, one]));
  const livePins = new Set(clean.pins);
  const pins: SyncedPin[] = [];
  clean.pins.forEach((id, order) => {
    const old = oldPins.get(id);
    if (old && !isGone(old) && old.order === order) {
      pins.push({ id, at: clampAt(old.at, now), order });
      return;
    }
    pins.push({ id, at: time, order });
  });
  for (const old of before?.pins ?? []) {
    if (livePins.has(old.id)) {
      continue;
    }
    if (isGone(old)) {
      const kept = clampAt(old.at, now);
      if (!expired(kept, now)) {
        pins.push({ ...old, at: kept, gone: true });
      }
      continue;
    }
    pins.push({ ...old, at: time, gone: true });
  }

  return { groups, pins };
};

const keptGroup = (group: SyncedGroup, at: number): SyncedGroup => ({
  id: group.id,
  name: group.name,
  chats: [...group.chats],
  at,
  ...(isGone(group) && { gone: true })
});

const keptPin = (pin: SyncedPin, at: number): SyncedPin => ({
  id: pin.id,
  at,
  order: pin.order,
  ...(isGone(pin) && { gone: true })
});

const groupKey = (group: SyncedGroup): string => JSON.stringify([group.name, group.chats, isGone(group)]);

const pinKey = (pin: SyncedPin): string => JSON.stringify([pin.order, isGone(pin)]);

const newerGroup = (a: SyncedGroup, b: SyncedGroup, now: number): SyncedGroup => {
  const atA = clampAt(a.at, now);
  const atB = clampAt(b.at, now);
  if (atA > atB) {
    return keptGroup(a, atA);
  }
  if (atB > atA) {
    return keptGroup(b, atB);
  }
  const aKey = groupKey(a);
  const bKey = groupKey(b);

  return keptGroup(aKey >= bKey ? a : b, atA);
};

const newerPin = (a: SyncedPin, b: SyncedPin, now: number): SyncedPin => {
  const atA = clampAt(a.at, now);
  const atB = clampAt(b.at, now);
  if (atA > atB) {
    return keptPin(a, atA);
  }
  if (atB > atA) {
    return keptPin(b, atB);
  }
  const aKey = pinKey(a);
  const bKey = pinKey(b);

  return keptPin(aKey >= bKey ? a : b, atA);
};

const byId = (a: string, b: string): number => {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }

  return 0;
};

export const merged = (a: SyncedRail, b: SyncedRail): SyncedRail => {
  const now = Date.now();
  const groupIds = new Set([...a.groups.map((one) => one.id), ...b.groups.map((one) => one.id)]);
  const groups: SyncedGroup[] = [];
  for (const id of groupIds) {
    const all = [...a.groups, ...b.groups].filter((one) => one.id === id);
    let best: SyncedGroup | null = null;
    for (const entry of all) {
      const kept = keptGroup(entry, clampAt(entry.at, now));
      best = best ? newerGroup(best, kept, now) : kept;
    }
    if (!best) {
      continue;
    }
    if (isGone(best) && expired(best.at, now)) {
      continue;
    }
    groups.push(best);
  }
  groups.sort((one, other) => one.at - other.at || byId(one.id, other.id));

  const pinIds = new Set([...a.pins.map((one) => one.id), ...b.pins.map((one) => one.id)]);
  const pins: SyncedPin[] = [];
  for (const id of pinIds) {
    const all = [...a.pins, ...b.pins].filter((one) => one.id === id);
    let best: SyncedPin | null = null;
    for (const entry of all) {
      const kept = keptPin(entry, clampAt(entry.at, now));
      best = best ? newerPin(best, kept, now) : kept;
    }
    if (!best) {
      continue;
    }
    if (isGone(best) && expired(best.at, now)) {
      continue;
    }
    pins.push(best);
  }
  pins.sort((one, other) => one.order - other.order || byId(one.id, other.id));

  return { groups, pins };
};

export const railOf = (synced: SyncedRail): ChatRail => {
  const groups = synced.groups.filter((one) => !isGone(one)).map((one) => ({ id: one.id, name: one.name, chats: [...one.chats] }));
  const pins = synced.pins
    .filter((one) => !isGone(one))
    .sort((one, other) => one.order - other.order || byId(one.id, other.id))
    .map((one) => one.id);

  return cleanRail({ groups, pins });
};

const sortedSynced = (synced: SyncedRail): SyncedRail => ({
  groups: [...synced.groups].sort((one, other) => byId(one.id, other.id)).map((one) => ({ ...one, chats: [...one.chats] })),
  pins: [...synced.pins].sort((one, other) => byId(one.id, other.id))
});

export const sameSynced = (a: SyncedRail, b: SyncedRail): boolean => JSON.stringify(sortedSynced(a)) === JSON.stringify(sortedSynced(b));
