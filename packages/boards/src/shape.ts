import type { Box } from './model';

export enum ShapeId {
  Rect = 'rect',
  Ellipse = 'ellipse',
  Pill = 'pill',
  Diamond = 'diamond',
  Hexagon = 'hexagon',
  Parallelogram = 'parallelogram',
  Cylinder = 'cylinder',
  Tube = 'tube',
  Document = 'document',
  Cloud = 'cloud',
  Person = 'person',
  Section = 'section',
  Table = 'table'
}

export enum FillId {
  Grey = 'grey',
  Orange = 'orange',
  Yellow = 'yellow',
  Green = 'green',
  Blue = 'blue',
  Purple = 'purple',
  None = 'none'
}

export type Size = { w: number; h: number };

export type TextBox = { x: number; y: number; w: number; h: number };

export type ShapeContent = { shape: ShapeId; title: string; text: string; fill: FillId; rows?: string[][] };

export type FillSpec = { label: string; fill: string; stroke: string; ink: string };

export type ShapeSpec = {
  label: string;
  path: (w: number, h: number) => string;
  defaultSize: Size;
  textBox: (w: number, h: number) => TextBox;
};

export const MAX_SHAPE_TITLE = 120;
export const MAX_SHAPE_TEXT = 2000;
export const MAX_SHAPE_ROWS = 24;
export const MAX_SHAPE_COLS = 8;
export const MAX_SHAPE_CELL = 120;

const SHAPES_BY_ID = new Set<string>(Object.values(ShapeId));
const FILLS_BY_ID = new Set<string>(Object.values(FillId));
const SECTION_TITLE_TOP = 40;
const CORNER_RADIUS = 12;
const TEXT_PAD_X = 0.12;
const TEXT_PAD_Y = 0.18;
const RECT_TEXT_PAD = 12;
const WAVE = 0.86;
const PARALLELOGRAM_SLANT = 0.2;
const HEX_SLANT = 0.25;
const CYLINDER_RY = 0.18;
const CYLINDER_RX = 0.18;
const PERSON_HEAD = 0.26;

const round = (value: number): number => Math.round(value * 100) / 100;

const p = (value: number): string => String(round(value));

const roundedPath = (w: number, h: number, top: number): string => {
  const r = Math.min(CORNER_RADIUS, w / 2, Math.max(0, h - top) / 2);
  const arc = `A${p(r)} ${p(r)} 0 0 1`;

  return `M${p(r)} ${p(top)} H${p(w - r)} ${arc} ${p(w)} ${p(top + r)} V${p(h - r)} ${arc} ${p(w - r)} ${p(h)} H${p(r)} ${arc} 0 ${p(h - r)} V${p(top + r)} ${arc} ${p(r)} ${p(top)} Z`;
};

const rectPath = (w: number, h: number): string => roundedPath(w, h, 0);

const ellipsePath = (w: number, h: number): string => {
  const rx = w / 2;
  const ry = h / 2;

  return `M0 ${p(ry)} A${p(rx)} ${p(ry)} 0 1 0 ${p(w)} ${p(ry)} A${p(rx)} ${p(ry)} 0 1 0 0 ${p(ry)} Z`;
};

const pillPath = (w: number, h: number): string => {
  const r = Math.min(w, h) / 2;

  return `M${p(r)} 0 H${p(w - r)} A${p(r)} ${p(r)} 0 0 1 ${p(w - r)} ${p(h)} H${p(r)} A${p(r)} ${p(r)} 0 0 1 ${p(r)} 0 Z`;
};

const diamondPath = (w: number, h: number): string => `M${p(w / 2)} 0 L${p(w)} ${p(h / 2)} L${p(w / 2)} ${p(h)} L0 ${p(h / 2)} Z`;

const hexagonPath = (w: number, h: number): string => `M${p(w * HEX_SLANT)} 0 L${p(w * (1 - HEX_SLANT))} 0 L${p(w)} ${p(h / 2)} L${p(w * (1 - HEX_SLANT))} ${p(h)} L${p(w * HEX_SLANT)} ${p(h)} L0 ${p(h / 2)} Z`;

const parallelogramPath = (w: number, h: number): string => {
  const slant = w * PARALLELOGRAM_SLANT;

  return `M${p(slant)} 0 L${p(w)} 0 L${p(w - slant)} ${p(h)} L0 ${p(h)} Z`;
};

const cylinderPath = (w: number, h: number): string => {
  const ry = Math.min(h * CYLINDER_RY, w * 0.35);
  const rx = w / 2;
  const arc = `A${p(rx)} ${p(ry)} 0 0 1`;

  return `M0 ${p(ry)} ${arc} ${p(w)} ${p(ry)} V${p(h - ry)} ${arc} 0 ${p(h - ry)} Z M${p(w)} ${p(ry)} ${arc} 0 ${p(ry)}`;
};

const tubePath = (w: number, h: number): string => {
  const rx = Math.min(w * CYLINDER_RX, h * 0.35);
  const arc = `A${p(rx)} ${p(h / 2)} 0 0 1`;

  return `M${p(rx)} 0 H${p(w - rx)} ${arc} ${p(w - rx)} ${p(h)} H${p(rx)} ${arc} ${p(rx)} 0 Z M${p(w - rx)} ${p(h)} ${arc} ${p(w - rx)} 0`;
};

const documentPath = (w: number, h: number): string => `M0 0 H${p(w)} V${p(h * WAVE)} C${p(w * 0.78)} ${p(h * 0.72)}, ${p(w * 0.68)} ${p(h)}, ${p(w * 0.5)} ${p(h * WAVE)} C${p(w * 0.32)} ${p(h * 0.72)}, ${p(w * 0.22)} ${p(h)}, 0 ${p(h * WAVE)} Z`;

const cloudPath = (w: number, h: number): string => `M${p(w * 0.25)} ${p(h * 0.85)} C${p(w * 0.05)} ${p(h * 0.85)}, 0 ${p(h * 0.55)}, ${p(w * 0.18)} ${p(h * 0.45)} C${p(w * 0.18)} ${p(h * 0.2)}, ${p(w * 0.42)} ${p(h * 0.1)}, ${p(w * 0.55)} ${p(h * 0.28)} C${p(w * 0.68)} ${p(h * 0.12)}, ${p(w * 0.92)} ${p(h * 0.2)}, ${p(w * 0.9)} ${p(h * 0.45)} C${p(w * 1.02)} ${p(h * 0.52)}, ${p(w * 0.98)} ${p(h * 0.85)}, ${p(w * 0.78)} ${p(h * 0.85)} Z`;

const personPath = (w: number, h: number): string => {
  const cx = w / 2;
  const cy = h * PERSON_HEAD;
  const r = Math.min(w, h) * 0.16;

  return `M${p(cx - r)} ${p(cy)} A${p(r)} ${p(r)} 0 1 0 ${p(cx + r)} ${p(cy)} A${p(r)} ${p(r)} 0 1 0 ${p(cx - r)} ${p(cy)} Z M${p(w * 0.12)} ${p(h)} C${p(w * 0.12)} ${p(h * 0.66)}, ${p(w * 0.28)} ${p(h * 0.52)}, ${p(w * 0.36)} ${p(h * 0.52)} H${p(w * 0.64)} C${p(w * 0.72)} ${p(h * 0.52)}, ${p(w * 0.88)} ${p(h * 0.66)}, ${p(w * 0.88)} ${p(h)} Z`;
};

const sectionHeader = (h: number): number => Math.min(SECTION_TITLE_TOP, h * 0.25);

const sectionPath = (w: number, h: number): string => roundedPath(w, h, sectionHeader(h));

const rectText = (w: number, h: number): TextBox => {
  const pad = Math.min(RECT_TEXT_PAD, w / 4, h / 4);

  return { x: pad, y: pad, w: w - pad * 2, h: h - pad * 2 };
};

const centeredText = (w: number, h: number): TextBox => ({ x: w * TEXT_PAD_X, y: h * TEXT_PAD_Y, w: w * (1 - TEXT_PAD_X * 2), h: h * (1 - TEXT_PAD_Y * 2) });

const sectionText = (w: number, h: number): TextBox => ({ x: 8, y: 0, w: Math.max(1, w - 16), h: Math.max(1, sectionHeader(h) - 4) });

export const SHAPES: Record<ShapeId, ShapeSpec> = {
  [ShapeId.Rect]: { label: 'Rectangle', path: rectPath, defaultSize: { w: 180, h: 110 }, textBox: rectText },
  [ShapeId.Ellipse]: { label: 'Circle', path: ellipsePath, defaultSize: { w: 180, h: 110 }, textBox: centeredText },
  [ShapeId.Pill]: { label: 'Pill', path: pillPath, defaultSize: { w: 180, h: 64 }, textBox: centeredText },
  [ShapeId.Diamond]: { label: 'Diamond', path: diamondPath, defaultSize: { w: 160, h: 120 }, textBox: centeredText },
  [ShapeId.Hexagon]: { label: 'Hexagon', path: hexagonPath, defaultSize: { w: 180, h: 110 }, textBox: centeredText },
  [ShapeId.Parallelogram]: { label: 'Parallelogram', path: parallelogramPath, defaultSize: { w: 180, h: 100 }, textBox: centeredText },
  [ShapeId.Cylinder]: { label: 'Cylinder', path: cylinderPath, defaultSize: { w: 140, h: 160 }, textBox: centeredText },
  [ShapeId.Tube]: { label: 'Horizontal cylinder', path: tubePath, defaultSize: { w: 200, h: 120 }, textBox: centeredText },
  [ShapeId.Document]: { label: 'Document', path: documentPath, defaultSize: { w: 160, h: 200 }, textBox: centeredText },
  [ShapeId.Cloud]: { label: 'Cloud', path: cloudPath, defaultSize: { w: 200, h: 130 }, textBox: centeredText },
  [ShapeId.Person]: { label: 'Person', path: personPath, defaultSize: { w: 120, h: 160 }, textBox: centeredText },
  [ShapeId.Section]: { label: 'Section', path: sectionPath, defaultSize: { w: 420, h: 280 }, textBox: sectionText },
  [ShapeId.Table]: { label: 'Table', path: rectPath, defaultSize: { w: 360, h: 180 }, textBox: centeredText }
};

export const PAGE_INK = 'currentColor';

export const FILLS: Record<FillId, FillSpec> = {
  [FillId.Grey]: { label: 'Grey', fill: '#c4c4c4', stroke: '#c4c4c4', ink: '#1a1a1a' },
  [FillId.Orange]: { label: 'Orange', fill: '#e39066', stroke: '#e39066', ink: '#1a1a1a' },
  [FillId.Yellow]: { label: 'Yellow', fill: '#f0d74c', stroke: '#f0d74c', ink: '#1a1a1a' },
  [FillId.Green]: { label: 'Green', fill: '#8ccb86', stroke: '#8ccb86', ink: '#1a1a1a' },
  [FillId.Blue]: { label: 'Blue', fill: '#8db6ee', stroke: '#8db6ee', ink: '#1a1a1a' },
  [FillId.Purple]: { label: 'Purple', fill: '#b79fe8', stroke: '#b79fe8', ink: '#1a1a1a' },
  [FillId.None]: { label: 'None', fill: 'none', stroke: '#8a8a85', ink: PAGE_INK }
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const cleanText = (value: unknown, cap: number): string | null => {
  if (value === undefined) {
    return '';
  }
  if (typeof value !== 'string') {
    return null;
  }

  return value.slice(0, cap);
};

function rowsOf(raw: unknown): string[][] | null {
  if (raw === undefined) {
    return [];
  }
  if (!Array.isArray(raw)) {
    return null;
  }
  const rows: string[][] = [];
  for (const row of raw.slice(0, MAX_SHAPE_ROWS)) {
    if (!Array.isArray(row)) {
      return null;
    }
    const cells: string[] = [];
    for (const cell of row.slice(0, MAX_SHAPE_COLS)) {
      if (typeof cell !== 'string') {
        return null;
      }
      cells.push(cell.slice(0, MAX_SHAPE_CELL));
    }
    rows.push(cells);
  }

  return rows;
}

export function parseShape(content: string): ShapeContent | null {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    return null;
  }
  if (!isRecord(raw) || typeof raw.shape !== 'string' || !SHAPES_BY_ID.has(raw.shape)) {
    return null;
  }
  const fill = raw.fill === undefined ? FillId.Grey : raw.fill;
  if (typeof fill !== 'string' || !FILLS_BY_ID.has(fill)) {
    return null;
  }
  const title = cleanText(raw.title, MAX_SHAPE_TITLE);
  const text = cleanText(raw.text, MAX_SHAPE_TEXT);
  if (title === null || text === null) {
    return null;
  }
  const base = { shape: raw.shape as ShapeId, title, text, fill: fill as FillId };
  if (raw.shape !== ShapeId.Table) {
    return base;
  }
  const rows = rowsOf(raw.rows);
  if (!rows) {
    return null;
  }

  return { ...base, rows };
}

export function serializeShape(content: ShapeContent): string {
  const ordered = { shape: content.shape, title: content.title, text: content.text, fill: content.fill, ...(content.shape === ShapeId.Table && { rows: content.rows ?? [] }) };

  return `${JSON.stringify(ordered, null, 2)}\n`;
}

export function blankShape(shape: ShapeId = ShapeId.Rect): ShapeContent {
  return { shape, title: '', text: '', fill: shape === ShapeId.Section ? FillId.None : FillId.Grey, ...(shape === ShapeId.Table && { rows: [['', ''], ['', '']] }) };
}

export function sectionContents(items: (Box & { id: string })[], sectionId: string): string[] {
  const section = items.find((one) => one.id === sectionId);
  if (!section) {
    return [];
  }

  return items
    .filter((one) => one.id !== sectionId && one.x >= section.x && one.y >= section.y && one.x + one.w <= section.x + section.w && one.y + one.h <= section.y + section.h)
    .map((one) => one.id);
}
