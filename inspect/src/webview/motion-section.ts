import { Lock, MotionField, Trigger, type FramerMotion } from '@feega/live-edit/framer-motion';
import { TimingField } from '@feega/live-edit/motion-edit';
import { UseKind, type Timing, type Use } from '@feega/live-edit/motion-model';
import { Preset, presetOfCss, presetRow } from '@feega/live-edit/motion-presets';
import { classMatches } from './motion-timeline';

export const CUSTOM = 'custom';

export type Cell<T> = { value: T | null; lock: Lock | null };

export type MotionView = { trigger: Cell<Trigger> | null; duration: Cell<number>; delay: Cell<number>; easing: Cell<Preset | typeof CUSTOM> };

export const LOCK_HINT: Record<Lock, string> = {
  [Lock.Dynamic]: 'Set by an expression: change it in code',
  [Lock.Spring]: 'A spring has no fixed duration: change it in code',
  [Lock.Triggers]: 'Several triggers are set: change them in code',
  [Lock.NoTarget]: 'No animation target to move'
};

const MS = 1000;

const cell = <T>(value: T | null, lock: Lock | undefined): Cell<T> => ({ value, lock: lock ?? null });

export const framerView = (f: FramerMotion): MotionView => ({
  trigger: cell(f.trigger, f.locks[MotionField.Trigger]),
  duration: cell(f.duration === null ? null : Math.round(f.duration * MS), f.locks[MotionField.Duration]),
  delay: cell(f.delay === null ? null : Math.round(f.delay * MS), f.locks[MotionField.Delay]),
  easing: cell(f.easing, f.locks[MotionField.Easing])
});

export const cssView = (timing: Timing): MotionView => ({
  trigger: null,
  duration: cell(timing.duration, undefined),
  delay: cell(timing.delay, undefined),
  easing: cell(presetOfCss(timing.easing) ?? CUSTOM, undefined)
});

const SECONDS_OF: Partial<Record<MotionField, (raw: string) => string>> = {
  [MotionField.Duration]: (raw) => String(Number(raw) / MS),
  [MotionField.Delay]: (raw) => String(Number(raw) / MS)
};

export const framerWrite = (field: MotionField, raw: string) => ({ field, value: SECONDS_OF[field]?.(raw) ?? raw });

const TIMING_FIELD: Partial<Record<MotionField, TimingField>> = {
  [MotionField.Duration]: TimingField.Duration,
  [MotionField.Delay]: TimingField.Delay,
  [MotionField.Easing]: TimingField.Easing
};

const CSS_VALUE: Partial<Record<MotionField, (raw: string) => string>> = {
  [MotionField.Duration]: (raw) => `${raw}ms`,
  [MotionField.Delay]: (raw) => `${raw}ms`,
  [MotionField.Easing]: (raw) => presetRow(raw as Preset).css
};

export const cssWrite = (field: MotionField, raw: string) => ({ field: TIMING_FIELD[field]!, value: CSS_VALUE[field]!(raw) });

type At = { file: string; line: number; col: number };

const USES: Record<UseKind, (use: Use, at: At, classes: string) => Timing | null> = {
  [UseKind.Tailwind]: (use, at) => (use.kind === UseKind.Tailwind && use.file === at.file && use.line === at.line && use.col === at.col ? use.transition : null),
  [UseKind.Transition]: (use, _at, classes) => (use.kind === UseKind.Transition && classMatches(use.selector, classes) ? use.timing : null),
  [UseKind.Animation]: () => null
};

export const useOf = (uses: Use[], at: At, classes: string): Use | null => uses.find((use) => USES[use.kind](use, at, classes)) ?? null;

export const timingOf = (use: Use): Timing | null => (use.kind === UseKind.Tailwind ? use.transition : use.kind === UseKind.Transition ? use.timing : null);

export enum Replay {
  Reload = 'reload',
  Hover = 'hover',
  Force = 'force'
}

export const replayOf = (framer: boolean, trigger: Trigger | null): Replay => (!framer ? Replay.Force : trigger === Trigger.Hover ? Replay.Hover : Replay.Reload);
