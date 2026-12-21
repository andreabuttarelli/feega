import { deviceOfRange, rangeName, rangeOfVariant, targetOf, type Breakpoints, type Range } from './breakpoints';
import { offsetOf, type LiveAt } from './class-patch';
import { elementRange, type ElementRange } from './element-range';
import type { FileChange, ReadFile } from './files';
import type { LiteralWritten } from './literal-text';
import { parentOf } from './move-node';
import { UNTRACKED_ELEMENT } from './refusal';
import type { Css } from './style-attr';

export enum TextStyle {
  Tailwind = 'tailwind',
  Css = 'css'
}

export type RuleWritten = { ok: true; changes: FileChange[] } | { ok: false; reason: string };

export type RuleWriter = (read: ReadFile, at: LiveAt, css: Css, media?: string) => Promise<RuleWritten>;

export type VariantAsk = { at: LiveAt; value: string; was: string; range: Range; set: Breakpoints; style: TextStyle; rules: RuleWriter };

type Part = { device: string | null; range?: Range; extras: string[]; raw: string; text: string };

type Group = { parent: ElementRange; parts: Part[]; stem: string };

type Step = (state: State) => Promise<string | null>;

type State = { text: string; others: Map<string, FileChange>; read: ReadFile; file: string };

const SPAN = 'span';
const PLAIN_TEXT = /^[^<>{}]*$/;
const CLASS_ATTR = /\s(class|className)="([^"{}]*)"/;
const HIDDEN = 'hidden';
const INLINE = 'inline';
const DISPLAY = 'display';
const NO_DISPLAY = 'none';
const REMOVED = '';
const BASE_DEVICE = 'base';
const JSX_FILE = /\.([tj]sx|m?js)$/;
const CSS_CLASS = /^(.+)-(base|tablet|phone|xl)$/;
const SPACE = ' ';
const ENTITIES: [RegExp, string][] = [
  [/&nbsp;/g, ' '],
  [/&lt;/g, '<'],
  [/&gt;/g, '>'],
  [/&quot;/g, '"'],
  [/&#39;/g, "'"],
  [/&amp;/g, '&']
];
const UNMATCHED = 'the text does not match the source';
const NOT_PLAIN = 'This text is not plain text in the source, so it cannot differ per device.';
const MARKUP_VALUE = 'Text with < > { or } cannot differ per device.';

const flat = (text: string) => ENTITIES.reduce((all, [pattern, plain]) => all.replace(pattern, plain), text).replace(/\s+/g, SPACE).trim();

const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const classesOf = (open: string) => open.match(CLASS_ATTR)?.[2].split(/\s+/).filter(Boolean) ?? [];

const attrOf = (file: string) => (JSX_FILE.test(file) ? 'className' : 'class');

type LiveWrittenRefusal = Extract<LiteralWritten, { ok: false }>;

const refused = (reason: string, at?: LiveAt): LiveWrittenRefusal => ({ ok: false, reason, at });

const variantOf = (set: Breakpoints, range: Range) => targetOf(set, rangeName(range.low, range.high))!.variant;

const mediaOf = (set: Breakpoints, range: Range) => targetOf(set, rangeName(range.low, range.high))!.media!;

function tailwindPart(set: Breakpoints, classes: string[], raw: string): Part | null {
  const isVariantClass = (c: string) => c === HIDDEN || c === INLINE || c.endsWith(`:${HIDDEN}`) || c.endsWith(`:${INLINE}`);
  const extras = classes.filter((c) => !isVariantClass(c));
  const base = { extras, raw, text: flat(raw) };
  if (!classes.includes(HIDDEN)) {
    return { device: null, ...base };
  }
  const shown = classes.filter((c) => c.endsWith(`:${INLINE}`));
  const range = shown.length === 1 ? rangeOfVariant(set, shown[0].slice(0, -`:${INLINE}`.length)) : null;
  return range ? { device: deviceOfRange(range), range, ...base } : null;
}

function cssPart(classes: string[], raw: string): (Part & { stem: string }) | null {
  const named = classes.map((c) => c.match(CSS_CLASS)).find((m) => m);
  if (!named) {
    return null;
  }
  return { device: named[2] === BASE_DEVICE ? null : named[2], extras: classes.filter((c) => c !== named[0]), raw, text: flat(raw), stem: named[1] };
}

function readGroup(text: string, parent: ElementRange, style: TextStyle, set: Breakpoints): Group | null {
  const parts: Part[] = [];
  let stem = '';
  let at = parent.openEnd + 1;
  while (at < parent.closeStart) {
    at += text.slice(at, parent.closeStart).match(/^\s*/)![0].length;
    if (at >= parent.closeStart) {
      break;
    }
    const span = elementRange(text, at);
    const raw = span ? text.slice(span.openEnd + 1, span.closeStart) : '';
    if (!span || span.tag !== SPAN || span.end > parent.closeStart || !PLAIN_TEXT.test(raw)) {
      return null;
    }
    const classes = classesOf(text.slice(span.start, span.openEnd + 1));
    const found = style === TextStyle.Tailwind ? tailwindPart(set, classes, raw.trim()) : cssPart(classes, raw.trim());
    if (!found) {
      return null;
    }
    stem = 'stem' in found && typeof found.stem === 'string' ? found.stem : stem;
    parts.push(found);
    at = span.end;
  }
  const bases = parts.filter((p) => p.device === null).length;
  return parts.length > 1 && bases === 1 && parts[0].device === null ? { parent, parts, stem } : null;
}

function freeStem(text: string, base: string): string {
  const taken = (stem: string) => new RegExp(`(?<![\\w-])${escaped(stem)}-(base|tablet|phone|xl)(?![\\w-])`).test(text);
  let stem = base;
  for (let n = 2; taken(stem); n++) {
    stem = `${base}-${n}`;
  }
  return stem;
}

function groupAt(text: string, start: number, ask: VariantAsk): Group | LiveWrittenRefusal {
  const element = elementRange(text, start);
  if (!element) {
    return refused(`${ask.at.file}:${ask.at.line}: ${UNTRACKED_ELEMENT}`, ask.at);
  }
  const parentStart = element.tag === SPAN ? parentOf(text, start) : -1;
  const parent = parentStart >= 0 ? elementRange(text, parentStart) : null;
  const group = parent ? readGroup(text, parent, ask.style, ask.set) : null;
  if (group) {
    return group;
  }
  const raw = text.slice(element.openEnd + 1, element.closeStart);
  if (!PLAIN_TEXT.test(raw)) {
    return refused(NOT_PLAIN, ask.at);
  }
  const open = text.slice(element.start, element.openEnd + 1);
  const stem = freeStem(text, classesOf(open)[0] ?? element.tag);
  return { parent: element, parts: [{ device: null, extras: [], raw: raw.trim(), text: flat(raw) }], stem };
}

const isRefusal = (found: Group | LiveWrittenRefusal): found is LiveWrittenRefusal => 'reason' in found;

type Edited = { parts: Part[]; added: Part | null; removed: Part | null } | null;

function edited(group: Group, ask: VariantAsk, value: string): Edited {
  const device = deviceOfRange(ask.range);
  const base = group.parts[0];
  const at = group.parts.findIndex((p) => p.device === device);
  const raw = value.replace(/&/g, '&amp;');
  if (at >= 0 && value === base.text) {
    return { parts: group.parts.filter((_, i) => i !== at), added: null, removed: group.parts[at] };
  }
  if (at >= 0) {
    const same = group.parts[at].text === value;
    return same ? null : { parts: group.parts.map((p, i) => (i === at ? { ...p, raw, text: value } : p)), added: null, removed: null };
  }
  if (value === base.text) {
    return null;
  }
  const added: Part = { device, range: ask.range, extras: [], raw, text: value };
  return { parts: [...group.parts, added], added, removed: null };
}

function tailwindMarkup(parts: Part[], set: Breakpoints, attr: string): string {
  const variants = parts.filter((p) => p.device !== null);
  const hides = variants.map((p) => `${variantOf(set, p.range!)}:${HIDDEN}`);
  const span = (classes: string[], raw: string) => `<span ${attr}="${classes.join(SPACE)}">${raw}</span>`;
  return [
    span([...parts[0].extras, ...hides], parts[0].raw),
    ...variants.map((p) => span([...p.extras, HIDDEN, `${variantOf(set, p.range!)}:${INLINE}`], p.raw))
  ].join('');
}

function cssMarkup(parts: Part[], stem: string, attr: string): string {
  return parts.map((p) => `<span ${attr}="${[...p.extras, `${stem}-${p.device ?? BASE_DEVICE}`].join(SPACE)}">${p.raw}</span>`).join('');
}

function atOfClass(text: string, file: string, name: string): LiveAt | null {
  const found = text.match(new RegExp(`<span\\b[^>]*\\s(?:class|className)="[^"]*(?<![\\w-])${escaped(name)}(?![\\w-])`));
  if (!found) {
    return null;
  }
  const before = text.slice(0, found.index).split('\n');
  return { file, line: before.length, col: before.at(-1)!.length + 1 };
}

const markupStep = (parent: ElementRange, markup: string): Step => async (state) => {
  state.text = state.text.slice(0, parent.openEnd + 1) + markup + state.text.slice(parent.closeStart);
  return null;
};

const ruleStep = (rules: RuleWriter, name: string, css: Css, media?: string): Step => async (state) => {
  const at = atOfClass(state.text, state.file, name);
  if (!at) {
    return `${state.file}: ${UNMATCHED}`;
  }
  const view: ReadFile = async (path) => (path === state.file ? state.text : (state.others.get(path)?.after ?? (await state.read(path))));
  const out = await rules(view, at, css, media);
  if (!out.ok) {
    return out.reason;
  }
  for (const change of out.changes) {
    if (change.path === state.file) {
      state.text = change.after;
      continue;
    }
    state.others.set(change.path, { ...change, before: state.others.get(change.path)?.before ?? change.before });
  }
  return null;
};

function cssRules(ask: VariantAsk, stem: string, part: Part, drop: boolean): Step[] {
  const media = mediaOf(ask.set, ask.range);
  const show = (value: string) => ({ [DISPLAY]: drop ? REMOVED : value });
  const own = `${stem}-${part.device}`;
  return [
    ruleStep(ask.rules, own, show(NO_DISPLAY)),
    ruleStep(ask.rules, `${stem}-${BASE_DEVICE}`, show(NO_DISPLAY), media),
    ruleStep(ask.rules, own, show(INLINE), media)
  ];
}

async function run(steps: Step[], state: State): Promise<string | null> {
  for (const step of steps) {
    const failure = await step(state);
    if (failure) {
      return failure;
    }
  }
  return null;
}

export async function textVariant(read: ReadFile, ask: VariantAsk): Promise<LiteralWritten> {
  const original = await read(ask.at.file);
  const start = original === null ? -1 : offsetOf(original, ask.at);
  if (original === null || start < 0 || original[start] !== '<') {
    return refused(`${ask.at.file}:${ask.at.line}: ${UNTRACKED_ELEMENT}`, ask.at);
  }
  const value = flat(ask.value);
  if (!PLAIN_TEXT.test(value)) {
    return refused(MARKUP_VALUE, ask.at);
  }
  const group = groupAt(original, start, ask);
  if (isRefusal(group)) {
    return group;
  }
  const device = deviceOfRange(ask.range);
  const shown = group.parts.find((p) => p.device === device) ?? group.parts[0];
  if (shown.text !== flat(ask.was)) {
    return refused(`${ask.at.file}:${ask.at.line}: ${UNMATCHED}`, ask.at);
  }
  const next = edited(group, ask, value);
  if (!next) {
    return { ok: true, changes: [] };
  }

  const attr = attrOf(ask.at.file);
  const wrapped = next.parts.length > 1;
  const markup = !wrapped ? next.parts[0].raw : ask.style === TextStyle.Tailwind ? tailwindMarkup(next.parts, ask.set, attr) : cssMarkup(next.parts, group.stem, attr);
  const state: State = { text: original, others: new Map(), read, file: ask.at.file };
  const styled = ask.style === TextStyle.Css;
  const steps: Step[] = [
    ...(styled && next.removed ? cssRules(ask, group.stem, next.removed, true) : []),
    markupStep(group.parent, markup),
    ...(styled && next.added ? cssRules(ask, group.stem, next.added, false) : [])
  ];
  const failure = await run(steps, state);
  if (failure) {
    return refused(failure, ask.at);
  }
  const own: FileChange[] = state.text === original ? [] : [{ path: ask.at.file, before: original, after: state.text }];
  return { ok: true, changes: [...own, ...state.others.values()] };
}

export type TextVariants = { base: string; devices: { device: string; text: string }[] };

export async function variantsOf(read: ReadFile, at: LiveAt, set: Breakpoints, style: TextStyle): Promise<TextVariants | null> {
  const text = await read(at.file);
  const start = text === null ? -1 : offsetOf(text, at);
  const element = text === null || start < 0 ? null : elementRange(text, start);
  if (!text || !element) {
    return null;
  }
  const parentStart = element.tag === SPAN ? parentOf(text, start) : -1;
  const parent = parentStart >= 0 ? elementRange(text, parentStart) : null;
  const group = (parent ? readGroup(text, parent, style, set) : null) ?? readGroup(text, element, style, set);

  return group ? { base: group.parts[0].text, devices: group.parts.slice(1).map((p) => ({ device: p.device!, text: p.text })) } : null;
}
