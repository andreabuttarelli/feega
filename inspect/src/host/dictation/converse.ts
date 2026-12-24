import { ToView, VoiceTalkAction, VoiceTalkState, type ViewMessage } from '../../messages';
import { TurnVerdict, turnVerdict, wordCount } from '../../talk/turn-end';
import { activityOf } from '../../talk/voice-activity';
import { isCommandPhrase } from '../../talk/voice-commands';
import type { Helper } from './dictation';
import { HelperError, HelperEventKind, type HelperEvent } from './dictation-events';
import { partialsOf } from './partials';
import type { Streamer } from './streamer';
import type { Transcript } from './whisper';

export type ConversePort = {
  ready: () => Promise<boolean>;
  recordingPath: () => string;
  spawn: (on: (event: HelperEvent) => void, recordTo: string) => Promise<Helper>;
  transcribe: (audio: string) => Promise<Transcript | null>;
  stream: Streamer;
  remove: (path: string) => Promise<unknown>;
  post: (message: ViewMessage) => void;
  clock: () => number;
  every: (run: () => void, ms: number) => () => void;
};

enum Mode {
  Idle = 'idle',
  Hold = 'hold',
  Locked = 'locked',
  Paused = 'paused'
}

enum Closing {
  Open = 'open',
  Send = 'send',
  Discard = 'discard'
}

type Take = {
  audio: string;
  helper: Helper | null;
  activity: ReturnType<typeof activityOf>;
  partials: ReturnType<typeof partialsOf>;
  closing: Closing;
  stopAsked: boolean;
  live: boolean;
  heardAll: string;
  consumed: number;
  startedAt: number;
  voiceAt: number;
  text: string;
  textAt: number;
  finalText: string | null;
  silentMs: number;
  levelAt: number;
  sent: boolean;
  exited: Promise<void>;
  exit: () => void;
};

const TICK_MS = 100;
const SLEEP_GAP_MS = 5000;
const MAX_SESSION_MS = 5 * 60 * 1000;
const LAG_TOLERANCE_MS = 300;

const remainderOf = (all: string, consumed: number) => all.split(/\s+/).filter(Boolean).slice(consumed).join(' ');

const COULD_NOT_START: Partial<Record<string, VoiceTalkState>> = {
  [HelperError.Denied]: VoiceTalkState.Denied
};

export function converse(port: ConversePort) {
  let mode = Mode.Idle;
  let take: Take | null = null;
  let previous: Promise<void> = Promise.resolve();
  let cancelTick: (() => void) | null = null;
  let lastTickAt = 0;

  const say = (state: VoiceTalkState, rest: { level?: number; text?: string; notice?: string } = {}) => port.post({ kind: ToView.VoiceTalk, state, ...rest });

  const stopTick = () => {
    cancelTick?.();
    cancelTick = null;
  };

  const release = (current: Take) => {
    current.closing = current.closing === Closing.Open ? Closing.Discard : current.closing;
    current.stopAsked = true;
    current.helper?.stop();
  };

  function newTake(): Take {
    let exit = () => undefined as void;
    const exited = new Promise<void>((resolve) => (exit = resolve));
    const audio = port.recordingPath();
    const now = port.clock();
    const current: Take = {
      audio,
      helper: null,
      activity: activityOf(),
      partials: partialsOf(port.stream, (text) => heardText(current, text)),
      closing: Closing.Open,
      stopAsked: false,
      live: true,
      heardAll: '',
      consumed: 0,
      startedAt: now,
      voiceAt: now,
      text: '',
      textAt: now,
      finalText: null,
      silentMs: 0,
      levelAt: now,
      sent: false,
      exited,
      exit
    };

    return current;
  }

  function heardText(current: Take, all: string) {
    if (current !== take) {
      return;
    }
    current.heardAll = all;
    current.consumed = Math.min(current.consumed, wordCount(all));
    const text = remainderOf(all, current.consumed);
    if (text === current.text) {
      return;
    }
    current.text = text;
    current.textAt = port.clock();
    say(VoiceTalkState.Listening, { text });
  }

  function sendTurn(current: Take, text: string) {
    const turn = text.trim();
    if (current.sent || !turn) {
      return;
    }
    current.sent = true;
    port.post({ kind: ToView.VoiceTurn, text: turn });
    say(VoiceTalkState.Listening, { text: '' });
  }

  async function transcribed(current: Take): Promise<string> {
    const heard = await port.transcribe(current.audio).catch(() => null);

    return heard?.text ?? '';
  }

  async function finishTurn(current: Take) {
    if (current.sent) {
      return;
    }
    sendTurn(current, current.live ? (current.finalText ?? current.text) : await transcribed(current));
  }

  function settle(current: Take) {
    current.partials.end();
    const finished = current.closing === Closing.Send ? finishTurn(current) : Promise.resolve();
    void finished.finally(() => port.remove(current.audio));
    afterExit(current);
    current.exit();
  }

  function heard(current: Take, event: HelperEvent) {
    current.partials.heard(event, current.audio);
    if (event.kind === HelperEventKind.Ready) {
      current.live = event.live;
      say(VoiceTalkState.Listening);
    } else if (event.kind === HelperEventKind.Level) {
      const now = port.clock();
      current.silentMs = current.activity.push(event.level, now).silentMs;
      current.voiceAt = now - current.silentMs;
      current.levelAt = now;
      say(VoiceTalkState.Listening, { level: event.level });
    } else if (event.kind === HelperEventKind.Text && event.final) {
      current.finalText = remainderOf(event.text, current.consumed);
    } else if (event.kind === HelperEventKind.Error) {
      current.closing = Closing.Discard;
      lost(current, COULD_NOT_START[event.code] ?? VoiceTalkState.Failed);
    } else if (event.kind === HelperEventKind.Exit) {
      settle(current);
    }
  }

  function lost(current: Take, state: VoiceTalkState) {
    if (current !== take || mode === Mode.Idle) {
      return;
    }
    mode = Mode.Idle;
    stopTick();
    say(state);
  }

  function afterExit(current: Take) {
    if (current !== take) {
      return;
    }
    take = null;
    if (mode === Mode.Locked) {
      void listen();
      return;
    }
    if (mode === Mode.Hold) {
      mode = Mode.Idle;
      say(VoiceTalkState.Off);
    }
  }

  async function listen() {
    const current = newTake();
    take = current;
    try {
      current.helper = await port.spawn((event) => heard(current, event), current.audio);
    } catch {
      current.exit();
      lost(current, VoiceTalkState.Failed);
      take = null;
      return;
    }
    previous = current.exited;
    if (current.stopAsked) {
      current.helper.stop();
    }
  }

  function tick() {
    const now = port.clock();
    const gap = now - lastTickAt;
    lastTickAt = now;
    const current = take;
    if (gap > SLEEP_GAP_MS) {
      cancel();
      return;
    }
    if (mode !== Mode.Locked || !current || current.closing !== Closing.Open || current.sent) {
      return;
    }
    const silentMs = current.silentMs + (now - current.levelAt);
    const verdict = turnVerdict({ text: current.text, silentMs, stableMs: now - current.textAt, command: isCommandPhrase(current.text), caughtUp: current.textAt >= current.voiceAt - LAG_TOLERANCE_MS });
    if (verdict === TurnVerdict.End) {
      endTurn(current);
    }
  }

  function endTurn(current: Take) {
    if (!current.live) {
      current.closing = Closing.Send;
      release(current);
      return;
    }
    sendTurn(current, current.text);
    current.consumed = wordCount(current.heardAll);
    current.text = '';
    current.textAt = port.clock();
    current.sent = false;
    if (port.clock() - current.startedAt > MAX_SESSION_MS) {
      current.closing = Closing.Discard;
      release(current);
    }
  }

  function cancel() {
    const current = take;
    mode = Mode.Idle;
    stopTick();
    say(VoiceTalkState.Off);
    if (current) {
      current.closing = Closing.Discard;
      release(current);
    }
  }

  async function begin(next: Mode.Hold | Mode.Locked) {
    if (mode !== Mode.Idle) {
      return;
    }
    mode = next;
    say(VoiceTalkState.Preparing);
    if (!(await port.ready())) {
      mode = Mode.Idle;
      say(VoiceTalkState.NeedsSetup);
      return;
    }
    if (mode === Mode.Idle) {
      return;
    }
    lastTickAt = port.clock();
    cancelTick = port.every(tick, TICK_MS);
    await previous;
    await listen();
  }

  function finish() {
    const current = take;
    if (mode !== Mode.Hold) {
      return;
    }
    stopTick();
    if (!current) {
      mode = Mode.Idle;
      say(VoiceTalkState.Off);
      return;
    }
    current.closing = Closing.Send;
    release(current);
  }

  function pause() {
    if (mode !== Mode.Locked) {
      return;
    }
    mode = Mode.Paused;
    say(VoiceTalkState.Paused);
    if (take) {
      take.closing = Closing.Discard;
      release(take);
    }
  }

  async function resume() {
    if (mode !== Mode.Paused) {
      return;
    }
    mode = Mode.Locked;
    say(VoiceTalkState.Listening, { text: '' });
    await previous;
    if (mode === Mode.Locked && !take) {
      await listen();
    }
  }

  const ACTIONS: Record<VoiceTalkAction, () => void | Promise<void>> = {
    [VoiceTalkAction.StartHold]: () => begin(Mode.Hold),
    [VoiceTalkAction.StartLocked]: () => begin(Mode.Locked),
    [VoiceTalkAction.Lock]: () => {
      mode = mode === Mode.Hold ? Mode.Locked : mode;
    },
    [VoiceTalkAction.Finish]: finish,
    [VoiceTalkAction.Cancel]: cancel,
    [VoiceTalkAction.Pause]: pause,
    [VoiceTalkAction.Resume]: resume
  };

  return {
    act: async (action: VoiceTalkAction) => ACTIONS[action]()
  };
}
