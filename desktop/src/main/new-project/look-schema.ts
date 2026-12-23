import { compositionFor } from '../../../../packages/home-ui/src/new-project/compositions';
import { CLEAN_SLOT, Density, LookLayout, Scale, SampleShape, TextCase, type DashData, type Item, type Look, type Palette } from '../../../../packages/home-ui/src/new-project/model';
import { slotKindOf } from '../../../../packages/home-ui/src/new-project/slots';
import { ALLOWED_FONTS } from './look-fonts';

export { ALLOWED_FONTS };

export type LookResult = { ok: true; look: Look } | { ok: false; reason: string };

const HEX = /^#[0-9a-f]{6}$/i;
const TRACKING = /^-?\d?\.?\d{1,3}em$/;
const FORBIDDEN_TEXT = /[<>{}`\\\u0000-\u001f]/;
const FENCE = /```(?:json)?\s*([\s\S]*?)```/;
const WORD_MAX = 28;
const SENTENCE_MAX = 120;
const MOOD_MAX = 64;
const NAV_MIN = 2;
const NAV_MAX = 4;
const ITEM_COUNT = 3;
const TABLE_COLUMNS = 3;
const TABLE_ROWS_MIN = 3;
const TABLE_ROWS_MAX = 5;
const CHART_BARS = [38, 56, 44, 72, 60, 88, 70];
const RADIUS_MAX = 28;
const WEIGHT_MIN = 300;
const WEIGHT_MAX = 900;
const TRACKING_LIMIT = 0.08;
const READABLE_RATIO = 4.5;
const BUTTON_RATIO = 3;
const LUMINANCE_OFFSET = 0.05;
const SLUG_MAX = 24;
const CHANNELS = [1, 3, 5];
const HEX_BASE = 16;
const MAX_CHANNEL = 255;
const LINEAR_KNEE = 0.03928;
const LINEAR_SLOPE = 12.92;
const GAMMA_OFFSET = 0.055;
const GAMMA_DIVISOR = 1.055;
const GAMMA = 2.4;
const WEIGHTS_OF = [0.2126, 0.7152, 0.0722];

const PALETTE_KEYS: (keyof Palette)[] = ['page', 'surface', 'ink', 'muted', 'accent', 'onAccent', 'line', 'spot'];
const FREE_LAYOUTS = [LookLayout.Poster, LookLayout.Glow, LookLayout.Board];

class Refusal extends Error {}

const refuse = (what: string): never => {
  throw new Refusal(what);
};

const record = (value: unknown, what: string): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : refuse(`${what} is missing`));

const clipped = (value: string, max: number): string => {
  if (value.length <= max) {
    return value;
  }
  const cut = value.slice(0, max);

  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).trim();
};

const text = (value: unknown, what: string, max: number): string => {
  if (typeof value !== 'string' || !value.trim() || FORBIDDEN_TEXT.test(value)) {
    return refuse(`${what} is not plain text`);
  }

  return clipped(value.trim(), max);
};

const colour = (value: unknown, what: string): string => (typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : refuse(`${what} is not a hex colour`));

const whole = (value: unknown, what: string, min: number, max: number): number => (Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : refuse(`${what} is out of range`));

const font = (value: unknown, what: string): string => (typeof value === 'string' && ALLOWED_FONTS.includes(value) ? value : refuse(`${what} is not an allowed font`));

const tracking = (value: unknown): string => (typeof value === 'string' && TRACKING.test(value) && Math.abs(parseFloat(value)) <= TRACKING_LIMIT ? value : refuse('tracking is not a short em value'));

const oneOf = <T extends string>(values: T[], value: unknown, what: string): T => (values.includes(value as T) ? (value as T) : refuse(`${what} is not allowed`));

const linear = (channel: number) => {
  const share = channel / MAX_CHANNEL;

  return share <= LINEAR_KNEE ? share / LINEAR_SLOPE : ((share + GAMMA_OFFSET) / GAMMA_DIVISOR) ** GAMMA;
};

const luminance = (hex: string) => CHANNELS.reduce((sum, at, index) => sum + WEIGHTS_OF[index] * linear(parseInt(hex.slice(at, at + 2), HEX_BASE)), 0);

const ratio = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);

  return (light + LUMINANCE_OFFSET) / (dark + LUMINANCE_OFFSET);
};

const paletteOf = (value: unknown): Palette => {
  const source = record(value, 'palette');
  const palette = Object.fromEntries(PALETTE_KEYS.map((key) => [key, colour(source[key], `palette ${key}`)])) as Palette;
  if (ratio(palette.ink, palette.page) < READABLE_RATIO) {
    refuse('the text is not readable on the page');
  }
  if (ratio(palette.onAccent, palette.accent) < BUTTON_RATIO) {
    refuse('the button text is not readable');
  }

  return palette;
};

const itemOf = (value: unknown): Item => {
  const source = record(value, 'item');

  return { title: text(source.title, 'item title', WORD_MAX), line: text(source.line, 'item line', SENTENCE_MAX) };
};

const listOf = <T>(value: unknown, what: string, min: number, max: number, one: (entry: unknown) => T): T[] =>
  Array.isArray(value) && value.length >= min && value.length <= max ? value.map(one) : refuse(`${what} has the wrong count`);

const cells = (value: unknown, what: string): string[] => listOf(value, what, TABLE_COLUMNS, TABLE_COLUMNS, (entry) => text(entry, `${what} cell`, WORD_MAX));

const dashOf = (value: unknown): DashData | null => {
  if (value === undefined) {
    return null;
  }
  const source = record(value, 'table');

  return { bars: CHART_BARS, head: cells(source.head, 'table head'), rows: listOf(source.rows, 'table rows', TABLE_ROWS_MIN, TABLE_ROWS_MAX, (row) => cells(row, 'table row')) };
};

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, SLUG_MAX);

const layoutOf = (slot: number, value: unknown): LookLayout => (slot === CLEAN_SLOT ? LookLayout.Clean : oneOf(FREE_LAYOUTS, value, 'layout'));

const jsonIn = (reply: string): unknown => {
  const body = FENCE.exec(reply)?.[1] ?? reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1);

  try {
    return JSON.parse(body);
  } catch {
    return refuse('the reply is not json');
  }
};

const lookOf = (source: Record<string, unknown>, slot: number, round: number): Look => {
  const name = text(source.name, 'name', WORD_MAX);

  return {
    id: `${slug(name)}-${slot}-${round}`,
    kind: slotKindOf(slot),
    name,
    mood: text(source.mood, 'mood', MOOD_MAX),
    brand: text(source.brand, 'brand', WORD_MAX),
    palette: paletteOf(source.palette),
    display: font(source.display, 'display font'),
    body: font(source.body, 'body font'),
    displayWeight: whole(source.displayWeight, 'weight', WEIGHT_MIN, WEIGHT_MAX),
    displayTracking: tracking(source.displayTracking),
    displayCase: oneOf(Object.values(TextCase), source.displayCase, 'case'),
    radius: whole(source.radius, 'radius', 0, RADIUS_MAX),
    headline: text(source.headline, 'headline', SENTENCE_MAX),
    lede: text(source.lede, 'lede', SENTENCE_MAX),
    nav: listOf(source.nav, 'nav', NAV_MIN, NAV_MAX, (entry) => text(entry, 'nav label', WORD_MAX)),
    button: text(source.button, 'button', WORD_MAX),
    section: text(source.section, 'section', WORD_MAX),
    items: listOf(source.items, 'items', ITEM_COUNT, ITEM_COUNT, itemOf),
    layout: layoutOf(slot, source.layout),
    composition: compositionFor(slot, round),
    density: oneOf(Object.values(Density), source.density, 'density'),
    scale: oneOf(Object.values(Scale), source.scale, 'scale'),
    shape: SampleShape.Page,
    dash: dashOf(source.table)
  };
};

export const lookFrom = (reply: string, slot: number, round: number): LookResult => {
  try {
    return { ok: true, look: lookOf(record(jsonIn(reply), 'look'), slot, round) };
  } catch (error) {
    if (error instanceof Refusal) {
      return { ok: false, reason: error.message };
    }
    throw error;
  }
};
