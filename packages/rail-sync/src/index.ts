export type ChatGroup = { id: string; name: string | null; chats: string[]; open?: true };

export type ChatRail = { groups: ChatGroup[]; pins: string[] };

export const GROUP_NAME_MAX = 40;

export const textOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

export const nameOf = (value: unknown): string | null => {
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

export const cleanRail = (value: unknown): ChatRail => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { groups: [], pins: [] };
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

export type SyncedGroup = { id: string; name: string | null; chats: string[]; at: number; since?: number; gone?: boolean };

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
  const since = item.since;
  if (!id || name === undefined || typeof at !== 'number' || !Number.isFinite(at)) {
    return null;
  }
  if (since !== undefined && (typeof since !== 'number' || !Number.isFinite(since))) {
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

  return { id, name, chats, at, ...(since !== undefined && { since }), ...(item.gone === true && { gone: true }) };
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
    const since = old ? clampAt(old.since ?? old.at, now) : time;
    if (old && !isGone(old) && old.name === group.name && sameChats(old.chats, group.chats)) {
      groups.push({ id: group.id, name: old.name, chats: [...old.chats], at: clampAt(old.at, now), since });
      continue;
    }
    groups.push({ id: group.id, name: group.name, chats: [...group.chats], at: time, since });
  }
  for (const old of before?.groups ?? []) {
    if (liveGroups.has(old.id)) {
      continue;
    }
    const since = clampAt(old.since ?? old.at, now);
    if (isGone(old)) {
      const kept = clampAt(old.at, now);
      if (!expired(kept, now)) {
        groups.push({ ...old, chats: [...old.chats], at: kept, since, gone: true });
      }
      continue;
    }
    groups.push({ ...old, chats: [...old.chats], at: time, since, gone: true });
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

const sinceOf = (group: SyncedGroup, now: number): number => clampAt(group.since ?? group.at, now);

const keptGroup = (group: SyncedGroup, at: number, since: number): SyncedGroup => ({
  id: group.id,
  name: group.name,
  chats: [...group.chats],
  at,
  since,
  ...(isGone(group) && { gone: true })
});

const keptPin = (pin: SyncedPin, at: number): SyncedPin => ({
  id: pin.id,
  at,
  order: pin.order,
  ...(isGone(pin) && { gone: true })
});

const groupKey = (group: SyncedGroup, now: number): string => JSON.stringify([group.name, group.chats, isGone(group), sinceOf(group, now)]);

const pinKey = (pin: SyncedPin): string => JSON.stringify([pin.order, isGone(pin)]);

const newerGroup = (a: SyncedGroup, b: SyncedGroup, now: number): SyncedGroup => {
  const atA = clampAt(a.at, now);
  const atB = clampAt(b.at, now);
  const sinceA = sinceOf(a, now);
  const sinceB = sinceOf(b, now);
  if (atA > atB) {
    return keptGroup(a, atA, sinceA);
  }
  if (atB > atA) {
    return keptGroup(b, atB, sinceB);
  }
  const aKey = groupKey(a, now);
  const bKey = groupKey(b, now);

  return aKey >= bKey ? keptGroup(a, atA, sinceA) : keptGroup(b, atB, sinceB);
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
      const kept = keptGroup(entry, clampAt(entry.at, now), sinceOf(entry, now));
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
  groups.sort((one, other) => sinceOf(one, now) - sinceOf(other, now) || byId(one.id, other.id));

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
