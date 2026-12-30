import { ToHost, ToView, TurnHow, VoiceTalkAction, VoiceTalkState, type HostMessage, type ViewMessage } from '../messages';
import { Effect, Gesture, TalkMode, initialTalk, talkStep, type TalkState } from '../talk/conversation';
import { Pending, VoiceIntent, VoiceStep, voiceStepOf } from '../talk/voice-commands';

export type ChatView = { working: boolean; answering: boolean; pending: Pending | null; draft: string };

export type VoiceTalkPort = {
  tohost: (message: HostMessage) => void;
  send: (text: string) => void;
  chat: () => ChatView;
  stop: () => void;
  undo: () => void;
  answer: (intent: VoiceIntent.Yes | VoiceIntent.No) => void;
  openMenu: () => void;
  closeMenu: () => void;
  menuOpen: () => boolean;
  intro?: { seen: () => boolean; mark: () => void };
};

export enum PillWord {
  None = '',
  Listening = 'listening',
  Thinking = 'thinking',
  Answering = 'answering'
}

const HOLD_MS = 250;
const DOUBLE_PRESS_MS = 350;
const SLIDE_UP_PX = 48;
const QUIET_MS = 60_000;
const QUIET_POLL_MS = 1000;
const TYPING_IDLE_MS = 4000;
const NEEDS_TAP = 'That one needs a tap';
const INTRO_KEY = 'feega.voice.intro';

const NOTICES: Partial<Record<VoiceTalkState, string>> = {
  [VoiceTalkState.Denied]: 'Microphone or speech access is off. Allow "Feega Dictation" in System Settings, Privacy & Security.',
  [VoiceTalkState.Failed]: 'Voice could not start.',
  [VoiceTalkState.NeedsSetup]: 'Voice needs a one-time download first.',
  [VoiceTalkState.NeedsModel]: 'Voice needs a speech model first.'
};

const HOST_ENDED = new Set([VoiceTalkState.Off, VoiceTalkState.Denied, VoiceTalkState.Failed, VoiceTalkState.NeedsSetup, VoiceTalkState.NeedsModel]);

const HOST_ACTIONS: Partial<Record<Effect, VoiceTalkAction>> = {
  [Effect.StartHold]: VoiceTalkAction.StartHold,
  [Effect.StartLocked]: VoiceTalkAction.StartLocked,
  [Effect.Lock]: VoiceTalkAction.Lock,
  [Effect.Finish]: VoiceTalkAction.Finish,
  [Effect.Cancel]: VoiceTalkAction.Cancel,
  [Effect.Pause]: VoiceTalkAction.Pause,
  [Effect.Resume]: VoiceTalkAction.Resume
};

export function pillWordOf({ listening, chat, words }: { listening: boolean; chat: ChatView; words: string }): PillWord {
  if (!listening) {
    return PillWord.None;
  }
  if (words || !chat.working) {
    return PillWord.Listening;
  }

  return chat.answering ? PillWord.Answering : PillWord.Thinking;
}

export const browserIntro = {
  seen: () => {
    try {
      return localStorage.getItem(INTRO_KEY) !== null;
    } catch {
      return false;
    }
  },
  mark: () => {
    try {
      localStorage.setItem(INTRO_KEY, '1');
    } catch {
      return;
    }
  }
};

const view = $state({ mode: TalkMode.Off, state: VoiceTalkState.Off, level: 0, words: '', notice: '', intro: false });

let port: VoiceTalkPort | null = null;
let machine: TalkState = initialTalk;
let holdTimer: ReturnType<typeof setTimeout> | null = null;
let holding = false;
let tapReady = false;
let pressedAt = 0;
let startY = 0;
let lastTapAt = 0;
let activityAt = 0;
let quietTimer: ReturnType<typeof setInterval> | null = null;
let typingTimer: ReturnType<typeof setTimeout> | null = null;
let lastSent = '';
let lastBase = '';

function clearTimers() {
  holdTimer && clearTimeout(holdTimer);
  quietTimer && clearInterval(quietTimer);
  typingTimer && clearTimeout(typingTimer);
  holdTimer = quietTimer = typingTimer = null;
}

function reset() {
  clearTimers();
  machine = initialTalk;
  holding = false;
  lastTapAt = 0;
  lastSent = '';
  lastBase = '';
  Object.assign(view, { mode: TalkMode.Off, state: VoiceTalkState.Off, level: 0, words: '', notice: '', intro: false });
}

const touched = () => (activityAt = Date.now());

function watchQuiet() {
  touched();
  quietTimer ??= setInterval(() => {
    if (port?.chat().working) {
      touched();
      return;
    }
    if (Date.now() - activityAt >= QUIET_MS) {
      dispatch(Gesture.QuietMinute);
    }
  }, QUIET_POLL_MS);
}

function watchTyping() {
  typingTimer && clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    if (port?.chat().draft) {
      watchTyping();
      return;
    }
    dispatch(Gesture.TypingIdle);
  }, TYPING_IDLE_MS);
}

function apply(effect: Effect) {
  const action = HOST_ACTIONS[effect];
  if (action) {
    port?.tohost({ kind: ToHost.VoiceTalk, action });
    return;
  }
  if (effect === Effect.OpenMenu) {
    port?.menuOpen() ? port.closeMenu() : port?.openMenu();
  } else if (effect === Effect.CloseMenu) {
    port?.closeMenu();
  }
}

function needsIntro(gesture: Gesture): boolean {
  const starting = gesture === Gesture.HoldElapsed || gesture === Gesture.DoubleTapped;

  return starting && machine.mode === TalkMode.Off && port?.intro !== undefined && !port.intro.seen();
}

function dispatch(gesture: Gesture) {
  if (needsIntro(gesture)) {
    view.intro = true;
    return;
  }
  const result = talkStep(machine, gesture);
  machine = result.state;
  view.mode = machine.mode;
  result.effects.forEach(apply);
  if (machine.mode === TalkMode.Off) {
    clearTimers();
    Object.assign(view, { level: 0, words: '', state: VoiceTalkState.Off });
    return;
  }
  if (machine.mode === TalkMode.Locked) {
    watchQuiet();
  }
  if (machine.mode === TalkMode.Paused && gesture === Gesture.Typed) {
    watchTyping();
  }
  if (gesture === Gesture.HoldElapsed || gesture === Gesture.DoubleTapped) {
    view.notice = '';
  }
}

function restart(text: string) {
  port?.stop();
  port?.send(text);
}

const TURN_HANDLERS: Record<TurnHow, (text: string, chat: ChatView) => void> = {
  [TurnHow.New]: (text) => {
    lastBase = '';
    lastSent = text;
    port?.send(text);
  },
  [TurnHow.Joins]: (text, chat) => {
    if (!chat.working || chat.answering || !lastSent) {
      lastBase = lastSent;
      lastSent = text;
      port?.send(text);
      return;
    }
    lastBase = lastSent;
    lastSent = `${lastSent} ${text}`;
    restart(lastSent);
  },
  [TurnHow.Replaces]: (text, chat) => {
    if (!chat.working || chat.answering) {
      return;
    }
    lastSent = lastBase ? `${lastBase} ${text}` : text;
    restart(lastSent);
  }
};

function spoken(text: string, how: TurnHow) {
  const chat = port?.chat();
  if (!port || !chat) {
    return;
  }
  const step = voiceStepOf(text, { working: chat.working, pending: chat.pending });
  if (step.step === VoiceStep.Send) {
    TURN_HANDLERS[how](step.text, chat);
  } else if (step.step === VoiceStep.NeedsTap) {
    view.notice = NEEDS_TAP;
  } else if (step.step === VoiceStep.Act) {
    act(step.intent);
  }
}

function act(intent: VoiceIntent) {
  if (intent === VoiceIntent.Stop) {
    port?.stop();
  } else if (intent === VoiceIntent.Undo) {
    port?.undo();
  } else {
    port?.answer(intent);
  }
}

function heardState(message: Extract<ViewMessage, { kind: ToView.VoiceTalk }>) {
  view.state = message.state;
  view.level = message.level ?? view.level;
  if (message.text !== undefined) {
    view.words = message.text;
    message.text && touched();
  }
  const notice = message.notice ?? NOTICES[message.state];
  if (notice) {
    view.notice = notice;
  }
  if (HOST_ENDED.has(message.state)) {
    dispatch(Gesture.HostStopped);
  }
}

export const voiceTalk = {
  view,

  bind(next: VoiceTalkPort) {
    reset();
    port = next;
  },

  unbind() {
    reset();
    port = null;
  },

  press(y: number) {
    machine.mode === TalkMode.Off && port?.tohost({ kind: ToHost.VoiceTalk, action: VoiceTalkAction.Warm });
    pressedAt = Date.now();
    startY = y;
    holding = false;
    tapReady = false;
    holdTimer && clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      holding = true;
      dispatch(Gesture.HoldElapsed);
    }, HOLD_MS);
  },

  move(y: number) {
    if (holding && startY - y >= SLIDE_UP_PX) {
      dispatch(Gesture.SlidUp);
    }
  },

  release() {
    holdTimer && clearTimeout(holdTimer);
    holdTimer = null;
    if (holding) {
      holding = false;
      dispatch(Gesture.Released);
      return;
    }
    tapReady = true;
  },

  tap() {
    if (!tapReady) {
      return;
    }
    tapReady = false;
    const doubled = machine.mode === TalkMode.Off && !port?.menuOpen() && pressedAt - lastTapAt < DOUBLE_PRESS_MS;
    lastTapAt = doubled ? 0 : pressedAt;
    dispatch(doubled ? Gesture.DoubleTapped : Gesture.Tapped);
  },

  installModel: () => port?.tohost({ kind: ToHost.VoiceTalk, action: VoiceTalkAction.InstallModel }),

  typed: () => dispatch(Gesture.Typed),
  escape: () => dispatch(Gesture.Escaped),
  hidden: () => dispatch(Gesture.WindowHidden),

  continueIntro() {
    port?.intro?.mark();
    view.intro = false;
    dispatch(Gesture.DoubleTapped);
  },

  heard(message: ViewMessage) {
    if (message.kind === ToView.VoiceTalk) {
      heardState(message);
    } else if (message.kind === ToView.VoiceTurn) {
      view.words = '';
      touched();
      spoken(message.text, message.how);
    }
  },

  word: (): PillWord => pillWordOf({ listening: view.mode !== TalkMode.Off, chat: port?.chat() ?? { working: false, answering: false, pending: null, draft: '' }, words: view.words }),

  attach(): () => void {
    const keys = (event: KeyboardEvent) => event.key === 'Escape' && voiceTalk.escape();
    const visibility = () => document.hidden && voiceTalk.hidden();
    window.addEventListener('keydown', keys);
    document.addEventListener('visibilitychange', visibility);

    return () => {
      window.removeEventListener('keydown', keys);
      document.removeEventListener('visibilitychange', visibility);
    };
  }
};
