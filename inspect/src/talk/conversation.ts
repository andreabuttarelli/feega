export enum TalkMode {
  Off = 'off',
  Hold = 'hold',
  Locked = 'locked',
  Paused = 'paused'
}

export enum Gesture {
  HoldElapsed = 'hold-elapsed',
  Tapped = 'tapped',
  DoubleTapped = 'double-tapped',
  Released = 'released',
  SlidUp = 'slid-up',
  Escaped = 'escaped',
  QuietMinute = 'quiet-minute',
  WindowHidden = 'window-hidden',
  Slept = 'slept',
  Typed = 'typed',
  TypingIdle = 'typing-idle',
  HostStopped = 'host-stopped'
}

export enum Effect {
  StartHold = 'start-hold',
  StartLocked = 'start-locked',
  Lock = 'lock',
  Finish = 'finish',
  Cancel = 'cancel',
  Pause = 'pause',
  Resume = 'resume',
  OpenMenu = 'open-menu',
  CloseMenu = 'close-menu'
}

export type TalkState = { mode: TalkMode };

export type TalkStepResult = { state: TalkState; effects: Effect[] };

export const initialTalk: TalkState = { mode: TalkMode.Off };

type Move = { to: TalkMode; effects: Effect[] };

const end = (effects: Effect[]): Move => ({ to: TalkMode.Off, effects });

const CANCEL = end([Effect.Cancel]);

const TABLE: Record<TalkMode, Partial<Record<Gesture, Move>>> = {
  [TalkMode.Off]: {
    [Gesture.HoldElapsed]: { to: TalkMode.Hold, effects: [Effect.StartHold] },
    [Gesture.Tapped]: end([Effect.OpenMenu]),
    [Gesture.DoubleTapped]: { to: TalkMode.Locked, effects: [Effect.CloseMenu, Effect.StartLocked] }
  },
  [TalkMode.Hold]: {
    [Gesture.Released]: end([Effect.Finish]),
    [Gesture.SlidUp]: { to: TalkMode.Locked, effects: [Effect.Lock] },
    [Gesture.Escaped]: CANCEL,
    [Gesture.WindowHidden]: CANCEL,
    [Gesture.Slept]: CANCEL,
    [Gesture.HostStopped]: end([])
  },
  [TalkMode.Locked]: {
    [Gesture.Escaped]: CANCEL,
    [Gesture.Tapped]: CANCEL,
    [Gesture.QuietMinute]: CANCEL,
    [Gesture.WindowHidden]: CANCEL,
    [Gesture.Slept]: CANCEL,
    [Gesture.Typed]: { to: TalkMode.Paused, effects: [Effect.Pause] },
    [Gesture.HostStopped]: end([])
  },
  [TalkMode.Paused]: {
    [Gesture.TypingIdle]: { to: TalkMode.Locked, effects: [Effect.Resume] },
    [Gesture.Escaped]: CANCEL,
    [Gesture.Tapped]: CANCEL,
    [Gesture.WindowHidden]: CANCEL,
    [Gesture.Slept]: CANCEL,
    [Gesture.HostStopped]: end([])
  }
};

export function talkStep(state: TalkState, gesture: Gesture): TalkStepResult {
  const move = TABLE[state.mode][gesture];
  if (!move) {
    return { state, effects: [] };
  }

  return { state: { mode: move.to }, effects: move.effects };
}
