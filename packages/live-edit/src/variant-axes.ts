import type { LiveAt } from './class-patch';
import { closeOf, entriesAt, splitTop, trimmedStart, type Entry } from './object-entries';
import { literalOf } from './literal-expr';

export enum AxisOrigin {
  Cva = 'cva',
  Tv = 'tv',
  Union = 'union'
}

export type VariantAxis = { prop: string; options: string[]; default: string | null; origin: AxisOrigin; classes: Record<string, string> };

export type VariantModel = { axes: VariantAxis[]; editAt: LiveAt | null };

type Found = { axes: VariantAxis[]; at: number | null };

const BOOLEAN_KEYS = new Set(['true', 'false']);
const MIN_OPTIONS = 2;
const STRING_UNION = /([A-Za-z_$][\w$]*)\??\s*:\s*((?:(?:'[^']*'|"[^"]*")\s*\|\s*)+(?:'[^']*'|"[^"]*")(?:\s*\|\s*(?:undefined|null))*)(?=\s*[;,}\n=)])/g;
const UNION_MEMBER = /'([^']*)'|"([^"]*)"/g;
const CONFIG_CALL = /\b(cva|tv)\s*\(/g;
const DECLARED_NAME = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*$/;

const CALL_ORIGIN: Record<string, AxisOrigin> = { cva: AxisOrigin.Cva, tv: AxisOrigin.Tv };

const baseOf = (file: string) => file.slice(file.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

const entry = (entries: Entry[], key: string) => entries.find((e) => e.key === key);

const objectOf = (text: string, e: Entry | undefined): Entry[] | null => (e ? entriesAt(text, trimmedStart(text, e)) : null);

function defaultsOf(text: string, config: Entry[]): Record<string, string> {
  const entries = objectOf(text, entry(config, 'defaultVariants')) ?? [];
  return Object.fromEntries(entries.flatMap((e) => {
    const value = literalOf(text.slice(e.start, e.end).trim())?.value;
    return typeof value === 'string' ? [[e.key, value]] : [];
  }));
}

function classesOf(text: string, options: Entry[]): Record<string, string> {
  return Object.fromEntries(options.flatMap((option) => {
    const value = literalOf(text.slice(option.start, option.end).trim())?.value;
    return typeof value === 'string' ? [[option.key, value]] : [];
  }));
}

function axesOfConfig(text: string, config: Entry[], origin: AxisOrigin): VariantAxis[] {
  const defaults = defaultsOf(text, config);
  const axes = objectOf(text, entry(config, 'variants')) ?? [];
  return axes.flatMap((axis) => {
    const entries = objectOf(text, axis) ?? [];
    const options = entries.map((option) => option.key);
    const usable = options.length >= MIN_OPTIONS && !options.some((key) => BOOLEAN_KEYS.has(key));
    return usable ? [{ prop: axis.key, options, default: defaults[axis.key] ?? null, origin, classes: classesOf(text, entries) }] : [];
  });
}

type Call = { name: string | null; origin: AxisOrigin; at: number; config: Entry[] };

function configCalls(text: string): Call[] {
  return [...text.matchAll(CONFIG_CALL)].flatMap((match) => {
    const open = match.index! + match[0].length - 1;
    const close = closeOf(text, open);
    const config = close < 0 ? undefined : splitTop(text, open + 1, close).map((arg) => entriesAt(text, trimmedStart(text, { key: '', ...arg }))).find((entries) => entries && entry(entries, 'variants'));
    const name = DECLARED_NAME.exec(text.slice(Math.max(0, match.index! - 80), match.index!))?.[1] ?? null;
    return config ? [{ name, origin: CALL_ORIGIN[match[1]], at: match.index!, config }] : [];
  });
}

function fromConfig(file: string, text: string): Found {
  const calls = configCalls(text);
  const component = baseOf(file).replace(/[-_]/g, '').toLowerCase();
  const call = calls.find((c) => c.name?.toLowerCase().startsWith(component)) ?? calls[0];
  return call ? { axes: axesOfConfig(text, call.config, call.origin), at: call.at } : { axes: [], at: null };
}

function assignedDefault(text: string, prop: string): string | null {
  const direct = new RegExp(`\\b${prop}\\s*=\\s*(?:'([^']*)'|"([^"]*)")`).exec(text);
  if (direct) {
    return direct[1] ?? direct[2];
  }
  const defaults = text.indexOf('withDefaults(');
  const keyed = defaults < 0 ? null : new RegExp(`\\b${prop}\\s*:\\s*(?:'([^']*)'|"([^"]*)")\\s*[,}]`).exec(text.slice(defaults));
  return keyed ? (keyed[1] ?? keyed[2]) : null;
}

function fromUnions(text: string): VariantAxis[] {
  return [...text.matchAll(STRING_UNION)].flatMap((match) => {
    const options = [...match[2].matchAll(UNION_MEMBER)].map((m) => m[1] ?? m[2]);
    return [{ prop: match[1], options, default: assignedDefault(text, match[1]), origin: AxisOrigin.Union, classes: {} }];
  });
}

const atOf = (file: string, text: string, offset: number): LiveAt => {
  const before = text.slice(0, offset).split('\n');
  return { file, line: before.length, col: before[before.length - 1].length + 1 };
};

export function variantsIn(file: string, text: string): VariantModel {
  const config = fromConfig(file, text);
  const taken = new Set(config.axes.map((axis) => axis.prop));
  const unions = fromUnions(text).filter((axis) => !taken.has(axis.prop));
  return { axes: [...config.axes, ...unions], editAt: config.at === null ? null : atOf(file, text, config.at) };
}
