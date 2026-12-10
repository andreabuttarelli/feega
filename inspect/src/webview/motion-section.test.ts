import { describe, expect, it } from 'vitest';
import { Lock, MotionField, Trigger, type FramerMotion } from '@feega/live-edit/framer-motion';
import { Preset } from '@feega/live-edit/motion-presets';
import { UseKind, type TailwindUse, type TransitionUse } from '@feega/live-edit/motion-model';
import { CUSTOM, LOCK_HINT, Replay, replayOf, cssView, cssWrite, framerView, framerWrite, useOf } from './motion-section';

const FRAMER: FramerMotion = { trigger: Trigger.Load, duration: 0.6, delay: null, easing: Preset.ExpoInOut, locks: {} };

describe('motion section for framer', () => {
  it('shows seconds as milliseconds and names the easing', () => {
    expect(framerView(FRAMER)).toMatchObject({ trigger: { value: Trigger.Load, lock: null }, duration: { value: 600 }, delay: { value: null }, easing: { value: Preset.ExpoInOut } });
  });

  it('carries the lock and its hint', () => {
    const view = framerView({ ...FRAMER, locks: { [MotionField.Duration]: Lock.Dynamic } });

    expect(view.duration.lock).toBe(Lock.Dynamic);
    expect(LOCK_HINT[Lock.Dynamic]).toMatch(/code/);
  });

  it('writes milliseconds as seconds', () => {
    expect(framerWrite(MotionField.Duration, '450')).toEqual({ field: MotionField.Duration, value: '0.45' });
    expect(framerWrite(MotionField.Easing, Preset.ExpoOut)).toEqual({ field: MotionField.Easing, value: Preset.ExpoOut });
  });
});

describe('motion section for css and tailwind', () => {
  const tailwind: TailwindUse = { kind: UseKind.Tailwind, file: 'src/a.tsx', line: 3, col: 5, animation: null, transition: { duration: 300, delay: 0, easing: 'cubic-bezier(0.87, 0, 0.13, 1)' } };

  it('finds the tailwind use at the element and ignores one without a transition', () => {
    expect(useOf([tailwind], { file: 'src/a.tsx', line: 3, col: 5 }, '')).toBe(tailwind);
    expect(useOf([{ ...tailwind, transition: null }], { file: 'src/a.tsx', line: 3, col: 5 }, '')).toBeNull();
  });

  it('finds a css transition by the class of the element', () => {
    const css: TransitionUse = { kind: UseKind.Transition, file: 'a.css', selector: '.card', property: 'all', timing: { duration: 200, delay: 0, easing: 'ease' } };

    expect(useOf([css], { file: 'src/a.tsx', line: 1, col: 1 }, 'card big')).toBe(css);
  });

  it('shows timing with no trigger row', () => {
    expect(cssView(tailwind.transition!)).toMatchObject({ trigger: null, duration: { value: 300 }, delay: { value: 0 }, easing: { value: Preset.ExpoInOut } });
  });

  it('calls an unknown easing custom', () => {
    expect(cssView({ duration: 1, delay: 0, easing: 'steps(4)' }).easing.value).toBe(CUSTOM);
  });

  it('writes milliseconds and the css form of a preset', () => {
    expect(cssWrite(MotionField.Duration, '250')).toEqual({ field: 'duration', value: '250ms' });
    expect(cssWrite(MotionField.Easing, Preset.ExpoInOut)).toEqual({ field: 'easing', value: 'cubic-bezier(0.87, 0, 0.13, 1)' });
  });
});

describe('replay', () => {
  it('reloads for load and in view, pokes hover, forces the css state', () => {
    expect(replayOf(true, Trigger.Load)).toBe(Replay.Reload);
    expect(replayOf(true, Trigger.InView)).toBe(Replay.Reload);
    expect(replayOf(true, Trigger.Hover)).toBe(Replay.Hover);
    expect(replayOf(false, null)).toBe(Replay.Force);
  });
});
