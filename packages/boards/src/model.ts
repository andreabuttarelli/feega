export enum ItemKind {
  Text = 'text',
  Image = 'image',
  Link = 'link',
  Doc = 'doc',
  Frame = 'frame',
  View = 'view',
  Component = 'component'
}

export enum Device {
  None = 'none',
  Phone = 'phone',
  Tablet = 'tablet',
  Desktop = 'desktop'
}

export const DEVICE_SIZE: Record<Device, { w: number; h: number } | null> = {
  [Device.None]: null,
  [Device.Phone]: { w: 390, h: 844 },
  [Device.Tablet]: { w: 820, h: 1180 },
  [Device.Desktop]: { w: 1280, h: 800 }
};

export type Placement = { id: string; kind: ItemKind; x: number; y: number; w: number; h: number; author: string | null; source: string; name?: string; hidden?: true; locked?: true; idea?: string; now?: true; device?: Device };

export type Item = Placement & { content: string };

export type Layout = { title: string; items: Placement[] };

export type Board = { id: string; title: string; items: Item[] };

export type Box = Pick<Placement, 'x' | 'y' | 'w' | 'h'>;

export const LAYOUT_FILE = 'board.json';

export const BOARDS_DIR = '.feega/boards';

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const isSafeId = (id: unknown): id is string => typeof id === 'string' && SAFE_ID.test(id);

const SAFE_SOURCE = /^[a-z0-9][a-z0-9-]{0,63}\.[a-z0-9]{1,6}$/;

export const MAX_NAME = 80;

const KINDS = new Set<string>(Object.values(ItemKind));

const DEVICES = new Set<string>(Object.values(Device));

const MAX_IDEA = 200;

export const directionOf = (raw: { idea?: unknown; now?: unknown; device?: unknown }): Pick<Placement, 'idea' | 'now' | 'device'> => {
  const idea = typeof raw.idea === 'string' ? raw.idea.trim().slice(0, MAX_IDEA) : '';

  return { ...(idea && { idea }), ...(raw.now === true && { now: true as const }), ...(typeof raw.device === 'string' && DEVICES.has(raw.device) && raw.device !== Device.None && { device: raw.device as Device }) };
};

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function placementOf(raw: any): Placement | null {
  if (!raw || !isSafeId(raw.id) || !KINDS.has(raw.kind) || typeof raw.source !== 'string' || !SAFE_SOURCE.test(raw.source)) {
    return null;
  }
  if (![raw.x, raw.y, raw.w, raw.h].every(finite) || raw.w <= 0 || raw.h <= 0) {
    return null;
  }

  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX_NAME) : '';

  return { id: raw.id, kind: raw.kind, x: raw.x, y: raw.y, w: raw.w, h: raw.h, author: typeof raw.author === 'string' ? raw.author : null, source: raw.source, ...(name && { name }), ...(raw.hidden === true && { hidden: true as const }), ...(raw.locked === true && { locked: true as const }), ...directionOf(raw) };
}

export function parseLayout(text: string, fallbackTitle: string): Layout {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    return { title: fallbackTitle, items: [] };
  }
  const seen = new Set<string>();
  const items = (Array.isArray(raw?.items) ? raw.items : []).flatMap((one: unknown) => {
    const placed = placementOf(one);
    if (!placed || seen.has(placed.id)) {
      return [];
    }
    seen.add(placed.id);

    return [placed];
  });

  return { title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title : fallbackTitle, items };
}

export function serializeLayout(layout: Layout): string {
  const rows = layout.items.map((item) => `    ${JSON.stringify({ id: item.id, kind: item.kind, x: item.x, y: item.y, w: item.w, h: item.h, author: item.author, source: item.source, ...(item.name && { name: item.name }), ...(item.hidden && { hidden: true }), ...(item.locked && { locked: true }), ...directionOf(item) })}`);
  const body = rows.length ? `\n${rows.join(',\n')}\n  ` : '';

  return `{\n  "title": ${JSON.stringify(layout.title)},\n  "items": [${body}]\n}\n`;
}

export function slug(title: string, taken: (id: string) => boolean): string {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'board';
  let id = base;
  for (let n = 2; taken(id); n++) {
    id = `${base}-${n}`;
  }

  return id;
}

const GAP = 40;

export function nextSlot(items: Box[]): { x: number; y: number } {
  if (items.length === 0) {
    return { x: 0, y: 0 };
  }

  return { x: Math.min(...items.map((one) => one.x)), y: Math.max(...items.map((one) => one.y + one.h)) + GAP };
}

export function hull(items: Box[]): Box | null {
  if (items.length === 0) {
    return null;
  }
  const x = Math.min(...items.map((one) => one.x));
  const y = Math.min(...items.map((one) => one.y));

  return { x, y, w: Math.max(...items.map((one) => one.x + one.w)) - x, h: Math.max(...items.map((one) => one.y + one.h)) - y };
}

const covers = (one: Box, spot: { x: number; y: number }, size: { w: number; h: number }): boolean => one.x < spot.x + size.w && spot.x < one.x + one.w && one.y < spot.y + size.h && spot.y < one.y + one.h;

export function clearSpot(items: Box[], slot: { x: number; y: number }, size: { w: number; h: number }): { x: number; y: number } {
  let spot = slot;
  for (let hit = items.find((one) => covers(one, spot, size)); hit; hit = items.find((one) => covers(one, spot, size))) {
    spot = { x: hit.x + hit.w + GAP, y: spot.y };
  }

  return spot;
}

export function nextToBox(neighbours: Box[], all: Box[], size: { w: number; h: number }): { x: number; y: number } {
  const around = hull(neighbours)!;

  return clearSpot(all, { x: around.x + around.w + GAP, y: around.y }, size);
}
