import { describe, expect, it } from 'vitest';
import { Effect, Gesture, TalkMode, initialTalk, talkStep, type TalkStepResult } from './conversation';

const at = (mode: TalkMode) => ({ mode });

type Row = { name: string; from: TalkMode; on: Gesture; to: TalkMode; effects: Effect[] };

const rows: Row[] = [
  { name: 'holding the face starts listening', from: TalkMode.Off, on: Gesture.HoldElapsed, to: TalkMode.Hold, effects: [Effect.StartHold] },
  { name: 'a short press opens the menu', from: TalkMode.Off, on: Gesture.Tapped, to: TalkMode.Off, effects: [Effect.OpenMenu] },
  { name: 'a second press right after closes the menu and locks', from: TalkMode.Off, on: Gesture.DoubleTapped, to: TalkMode.Locked, effects: [Effect.CloseMenu, Effect.StartLocked] },
  { name: 'releasing a hold sends what was said', from: TalkMode.Hold, on: Gesture.Released, to: TalkMode.Off, effects: [Effect.Finish] },
  { name: 'sliding up while holding locks hands free', from: TalkMode.Hold, on: Gesture.SlidUp, to: TalkMode.Locked, effects: [Effect.Lock] },
  { name: 'Esc during a hold throws it away', from: TalkMode.Hold, on: Gesture.Escaped, to: TalkMode.Off, effects: [Effect.Cancel] },
  { name: 'releasing after locking does nothing', from: TalkMode.Locked, on: Gesture.Released, to: TalkMode.Locked, effects: [] },
  { name: 'Esc ends hands free', from: TalkMode.Locked, on: Gesture.Escaped, to: TalkMode.Off, effects: [Effect.Cancel] },
  { name: 'a tap on the face ends hands free', from: TalkMode.Locked, on: Gesture.Tapped, to: TalkMode.Off, effects: [Effect.Cancel] },
  { name: 'a quiet minute ends hands free', from: TalkMode.Locked, on: Gesture.QuietMinute, to: TalkMode.Off, effects: [Effect.Cancel] },
  { name: 'the window hiding ends hands free', from: TalkMode.Locked, on: Gesture.WindowHidden, to: TalkMode.Off, effects: [Effect.Cancel] },
  { name: 'the computer sleeping ends hands free', from: TalkMode.Locked, on: Gesture.Slept, to: TalkMode.Off, effects: [Effect.Cancel] },
  { name: 'typing pauses listening', from: TalkMode.Locked, on: Gesture.Typed, to: TalkMode.Paused, effects: [Effect.Pause] },
  { name: 'a pause ends after typing stops', from: TalkMode.Paused, on: Gesture.TypingIdle, to: TalkMode.Locked, effects: [Effect.Resume] },
  { name: 'Esc while paused ends it', from: TalkMode.Paused, on: Gesture.Escaped, to: TalkMode.Off, effects: [Effect.Cancel] },
  { name: 'a tap on the face while paused ends it', from: TalkMode.Paused, on: Gesture.Tapped, to: TalkMode.Off, effects: [Effect.Cancel] },
  { name: 'the host stopping ends the mode without stopping it again', from: TalkMode.Locked, on: Gesture.HostStopped, to: TalkMode.Off, effects: [] },
  { name: 'the host stopping a hold ends it', from: TalkMode.Hold, on: Gesture.HostStopped, to: TalkMode.Off, effects: [] },
  { name: 'typing while off does nothing', from: TalkMode.Off, on: Gesture.Typed, to: TalkMode.Off, effects: [] },
  { name: 'Esc while off does nothing', from: TalkMode.Off, on: Gesture.Escaped, to: TalkMode.Off, effects: [] },
  { name: 'a hold elapsing while already listening does nothing', from: TalkMode.Locked, on: Gesture.HoldElapsed, to: TalkMode.Locked, effects: [] }
];

describe('the conversation mode', () => {
  it('starts off', () => {
    expect(initialTalk).toEqual(at(TalkMode.Off));
  });

  it.each(rows)('$name', ({ from, on, to, effects }) => {
    const result: TalkStepResult = talkStep(at(from), on);

    expect(result.state.mode).toBe(to);
    expect(result.effects).toEqual(effects);
  });
});
