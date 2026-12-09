import { offsetOf, type LiveAt } from './class-patch';
import type { ReadFile } from './files';
import { literalOf } from './literal-expr';
import { PRESETS, Preset, presetOfFramer } from './motion-presets';
import { entriesAt, trimmedStart, type Entry } from './object-entries';
import { Delimiter, attributesOf, insertAttribute, removeAttribute, tagNameAt, type Attribute } from './open-tag';
import type { TextWritten } from './literal-text';
import { UNTRACKED_ELEMENT } from './refusal';

export enum Trigger {
  Load = 'load',
  InView = 'in-view',
  Hover = 'hover'
}

export enum MotionField {
  Trigger = 'trigger',
  Duration = 'duration',
  Delay = 'delay',
  Easing = 'easing'
}

export enum Lock {
  Dynamic = 'dynamic',
  Spring = 'spring',
  Triggers = 'triggers',
  NoTarget = 'no-target'
}

export const CUSTOM_EASING = 'custom';

export type FramerMotion = { trigger: Trigger | null; duration: number | null; delay: number | null; easing: Preset | typeof CUSTOM_EASING | null; locks: Partial<Record<MotionField, Lock>> };

export type FramerWritten = { ok: true; text: string } | { ok: false; reason: string };

const MOTION_TAG = /^(motion|m)\./;
const TRANSITION = 'transition';
const INITIAL = 'initial';
const SPRING_KEYS = ['stiffness', 'damping', 'mass', 'bounce', 'velocity'];
const TWEEN_TYPES = new Set(['tween', undefined]);
const TIMING_FIELDS = [MotionField.Duration, MotionField.Delay, MotionField.Easing];
const KEY_OF: Record<MotionField.Duration | MotionField.Delay | MotionField.Easing, string> = { [MotionField.Duration]: 'duration', [MotionField.Delay]: 'delay', [MotionField.Easing]: 'ease' };

const TRIGGER_PROP: Record<Trigger, string> = { [Trigger.Load]: 'animate', [Trigger.InView]: 'whileInView', [Trigger.Hover]: 'whileHover' };

const triggersOf = (attributes: Attribute[]): Trigger[] => (Object.keys(TRIGGER_PROP) as Trigger[]).filter((trigger) => attributes.some((a) => a.name === TRIGGER_PROP[trigger]));

const isMotionTag = (text: string, start: number) => MOTION_TAG.test(tagNameAt(text, start) ?? '');

const objectStart = (text: string, attribute: Attribute): number | null => (attribute.delimiter === Delimiter.Brace && text[trimmedStartOf(text, attribute)] === '{' ? trimmedStartOf(text, attribute) : null);

const trimmedStartOf = (text: string, attribute: Attribute) => trimmedStart(text, { key: '', start: attribute.valueStart, end: attribute.valueEnd });

const literalAt = (text: string, entry: Entry) => literalOf(text.slice(entry.start, entry.end).trim());

const lockAll = (lock: Lock): Partial<Record<MotionField, Lock>> => Object.fromEntries(TIMING_FIELDS.map((field) => [field, lock]));

function triggerLock(triggers: Trigger[]): Partial<Record<MotionField, Lock>> {
  if (triggers.length > 1) {
    return { [MotionField.Trigger]: Lock.Triggers };
  }
  return triggers.length ? {} : { [MotionField.Trigger]: Lock.NoTarget };
}

function timingOf(text: string, transition: Attribute | undefined): Pick<FramerMotion, 'duration' | 'delay' | 'easing'> & { locks: FramerMotion['locks'] } {
  const none = { duration: null, delay: null, easing: null };
  if (!transition) {
    return { ...none, locks: {} };
  }
  const open = objectStart(text, transition);
  const entries = open === null ? null : entriesAt(text, open);
  if (!entries) {
    return { ...none, locks: lockAll(Lock.Dynamic) };
  }
  const value = (key: string) => {
    const entry = entries.find((e) => e.key === key);
    return entry ? { entry, literal: literalAt(text, entry) } : null;
  };
  const type = value('type');
  if (SPRING_KEYS.some((key) => value(key)) || !TWEEN_TYPES.has(type?.literal ? String(type.literal.value) : undefined)) {
    return { ...none, locks: lockAll(Lock.Spring) };
  }
  const locks: FramerMotion['locks'] = {};
  const number = (field: MotionField.Duration | MotionField.Delay) => {
    const found = value(KEY_OF[field]);
    if (found && typeof found.literal?.value !== 'number') {
      locks[field] = Lock.Dynamic;
    }
    return typeof found?.literal?.value === 'number' ? found.literal.value : null;
  };
  const duration = number(MotionField.Duration);
  const delay = number(MotionField.Delay);
  const ease = value(KEY_OF[MotionField.Easing]);
  if (ease && !ease.literal) {
    locks[MotionField.Easing] = Lock.Dynamic;
  }
  const easing = ease?.literal ? (presetOfFramer(ease.literal.value) ?? CUSTOM_EASING) : null;
  return { duration, delay, easing, locks };
}

export function framerRead(text: string, start: number): FramerMotion | null {
  if (!isMotionTag(text, start)) {
    return null;
  }
  const attributes = attributesOf(text, start);
  const triggers = triggersOf(attributes);
  const timing = timingOf(text, attributes.find((a) => a.name === TRANSITION));
  return { trigger: triggers.length === 1 ? triggers[0] : null, duration: timing.duration, delay: timing.delay, easing: timing.easing, locks: { ...triggerLock(triggers), ...timing.locks } };
}

const refuse = (reason: string): FramerWritten => ({ ok: false, reason });

const renamed = (text: string, attribute: Attribute, name: string) => text.slice(0, attribute.start) + name + text.slice(attribute.start + attribute.name.length);

function triggerWritten(text: string, start: number, trigger: Trigger): FramerWritten {
  const attributes = attributesOf(text, start);
  const current = triggersOf(attributes);
  if (current.length !== 1) {
    return refuse(current.length ? 'several triggers are set: change them in code' : 'there is no animation target to move');
  }
  const moved = renamed(text, attributes.find((a) => a.name === TRIGGER_PROP[current[0]])!, TRIGGER_PROP[trigger]);
  const initial = trigger === Trigger.Hover ? attributesOf(moved, start).find((a) => a.name === INITIAL) : undefined;
  return { ok: true, text: initial ? removeAttribute(moved, initial) : moved };
}

const fragmentOf = (field: MotionField, value: string): string | null => (field === MotionField.Easing ? (PRESETS.find((p) => p.id === value)?.framer ?? null) : Number.isFinite(Number(value)) ? String(Number(value)) : null);

function timingWritten(text: string, start: number, field: MotionField.Duration | MotionField.Delay | MotionField.Easing, value: string): FramerWritten {
  const fragment = fragmentOf(field, value);
  if (fragment === null) {
    return refuse(`${value} is not a valid ${field}`);
  }
  const key = KEY_OF[field];
  const transition = attributesOf(text, start).find((a) => a.name === TRANSITION);
  if (!transition) {
    return { ok: true, text: insertAttribute(text, start, `${TRANSITION}={{ ${key}: ${fragment} }}`) };
  }
  const open = objectStart(text, transition);
  const entries = open === null ? null : entriesAt(text, open);
  if (open === null || !entries) {
    return refuse('the transition comes from an expression: change it where it is declared');
  }
  const existing = entries.find((e) => e.key === key);
  if (existing && !literalAt(text, existing)) {
    return refuse(`${key} comes from an expression: change it where it is declared`);
  }
  if (existing) {
    const raw = text.slice(existing.start, existing.end);
    const from = existing.start + raw.length - raw.trimStart().length;
    return { ok: true, text: `${text.slice(0, from)}${fragment}${text.slice(existing.start + raw.trimEnd().length)}` };
  }
  const last = entries.at(-1);
  if (!last) {
    return { ok: true, text: `${text.slice(0, open + 1)} ${key}: ${fragment} ${text.slice(open + 1)}` };
  }
  const at = last.start + text.slice(last.start, last.end).trimEnd().length;
  return { ok: true, text: `${text.slice(0, at)}, ${key}: ${fragment}${text.slice(at)}` };
}

export function framerWrite(text: string, start: number, field: MotionField, value: string): FramerWritten {
  if (!isMotionTag(text, start)) {
    return refuse('this is not a motion element');
  }
  return field === MotionField.Trigger ? triggerWritten(text, start, value as Trigger) : timingWritten(text, start, field, value);
}

async function elementAt(read: ReadFile, at: LiveAt): Promise<{ text: string; start: number } | { reason: string }> {
  const text = await read(at.file);
  const start = text === null ? -1 : offsetOf(text, at);
  return text === null || start < 0 || text[start] !== '<' ? { reason: `${at.file}:${at.line}: ${UNTRACKED_ELEMENT}` } : { text, start };
}

export async function framerAt(read: ReadFile, at: LiveAt): Promise<FramerMotion | null> {
  const found = await elementAt(read, at);
  return 'reason' in found ? null : framerRead(found.text, found.start);
}

export async function framerWriteAt(read: ReadFile, at: LiveAt, field: MotionField, value: string): Promise<TextWritten> {
  const found = await elementAt(read, at);
  if ('reason' in found) {
    return { ok: false, reason: found.reason, at };
  }
  const out = framerWrite(found.text, found.start, field, value);
  return out.ok ? { ok: true, change: { path: at.file, before: found.text, after: out.text } } : { ok: false, reason: out.reason, at };
}

