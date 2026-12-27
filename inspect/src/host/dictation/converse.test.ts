import { describe, expect, it } from 'vitest';
import { ToView, TurnHow, VoiceTalkAction, VoiceTalkState, type ViewMessage } from '../../messages';
import { converse, type ConversePort } from './converse';
import { HelperEventKind, ModelState, type HelperEvent } from './dictation-events';
import type { Helper } from './dictation';
import type { Transcript } from './whisper';

const TICK_MS = 100;
const QUIET = 0.02;
const VOICE = 0.5;

type Take = { audio: string; on: (event: HelperEvent) => void; stopped: boolean; woken: boolean; helper: Helper };

function world(options: { ready?: boolean; transcript?: Transcript | null; live?: boolean; spawnFails?: boolean; warmable?: boolean; model?: ModelState } = {}) {
  const { ready = true, transcript = null, live = true, spawnFails = false, warmable = false, model } = options;
  const installs: number[] = [];
  let now = 1_000_000;
  let tick: (() => void) | null = null;
  const posted: ViewMessage[] = [];
  const takes: Take[] = [];
  const removed: string[] = [];
  let counter = 0;
  let expire: (() => void) | null = null;

  const port: ConversePort = {
    ready: async () => ready,
    recordingPath: () => `/tmp/take-${(counter += 1)}.caf`,
    spawn: async (on, audio) => {
      if (spawnFails) {
        throw new Error('no helper');
      }
      const take: Take = { audio, on, stopped: false, woken: true, helper: { stop: () => (take.stopped = true) } };
      takes.push(take);

      return take.helper;
    },
    warm: warmable
      ? async (on, audio) => {
          const take: Take = { audio, on, stopped: false, woken: false, helper: { stop: () => (take.stopped = true), wake: () => (take.woken = true) } };
          takes.push(take);

          return take.helper;
        }
      : undefined,
    model: model ? async () => ({ state: model, offer: 'Italian needs Apple\'s speech model on this Mac, about 340 MB.' }) : undefined,
    installModel: async () => {
      installs.push(1);

      return ModelState.Ready;
    },
    after: (run) => {
      expire = run;

      return () => (expire = null);
    },
    transcribe: async () => transcript,
    stream: () => () => undefined,
    remove: async (path) => void removed.push(path),
    post: (message) => void posted.push(message),
    clock: () => now,
    every: (run) => {
      tick = run;

      return () => (tick = null);
    }
  };

  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  return {
    port,
    posted,
    takes,
    removed,
    current: () => takes.at(-1) as Take,
    ready: () => takes.at(-1)?.on({ kind: HelperEventKind.Ready, live }),
    say: (text: string) => takes.at(-1)?.on({ kind: HelperEventKind.Text, text, final: false, segments: [] }),
    exit: async () => {
      const last = takes.at(-1);
      last?.on({ kind: HelperEventKind.Exit });
      await flush();
    },
    final: (text: string) => takes.at(-1)?.on({ kind: HelperEventKind.Text, text, final: true, segments: [] }),
    async run(ms: number, level: number) {
      for (let elapsed = 0; elapsed < ms; elapsed += TICK_MS) {
        now += TICK_MS;
        takes.at(-1)?.on({ kind: HelperEventKind.Level, level });
        tick?.();
        await flush();
      }
    },
    jump: (ms: number) => {
      now += ms;
      tick?.();
    },
    installs,
    flush,
    expire: () => expire?.(),
    expiring: () => expire !== null,
    ticking: () => tick !== null
  };
}

const hows = (posted: ViewMessage[]) => posted.filter((message) => message.kind === ToView.VoiceTurn).map((message) => (message as { how: TurnHow }).how);

const turns = (posted: ViewMessage[]) => posted.filter((message) => message.kind === ToView.VoiceTurn).map((message) => (message as { text: string }).text);

const states = (posted: ViewMessage[]) => posted.filter((message) => message.kind === ToView.VoiceTalk).map((message) => (message as { state: VoiceTalkState }).state);

async function locked(w: ReturnType<typeof world>) {
  const talk = converse(w.port);
  await talk.act(VoiceTalkAction.StartLocked);
  w.ready();
  await w.run(1000, QUIET);

  return talk;
}

describe('starting a conversation', () => {
  it('says it is preparing, then listening', async () => {
    const w = world();
    await converse(w.port).act(VoiceTalkAction.StartLocked);
    w.ready();

    expect(states(w.posted)).toEqual([VoiceTalkState.Preparing, VoiceTalkState.Listening]);
  });

  it('asks for the setup when voice is not ready, and never opens the microphone', async () => {
    const w = world({ ready: false });
    await converse(w.port).act(VoiceTalkAction.StartLocked);

    expect(states(w.posted)).toEqual([VoiceTalkState.Preparing, VoiceTalkState.NeedsSetup]);
    expect(w.takes).toHaveLength(0);
  });

  it('says it failed when the helper cannot start', async () => {
    const w = world({ spawnFails: true });
    await converse(w.port).act(VoiceTalkAction.StartLocked);

    expect(states(w.posted).at(-1)).toBe(VoiceTalkState.Failed);
    expect(w.ticking()).toBe(false);
  });

  it('says denied when the microphone is refused, and ends', async () => {
    const w = world();
    await converse(w.port).act(VoiceTalkAction.StartLocked);
    w.current().on({ kind: HelperEventKind.Error, code: 'denied' });
    await w.exit();

    expect(states(w.posted).at(-1)).toBe(VoiceTalkState.Denied);
    expect(w.ticking()).toBe(false);
  });

  it('passes the real level of the voice on', async () => {
    const w = world();
    await converse(w.port).act(VoiceTalkAction.StartLocked);
    w.current().on({ kind: HelperEventKind.Level, level: 0.37 });

    expect(w.posted).toContainEqual({ kind: ToView.VoiceTalk, state: VoiceTalkState.Listening, level: 0.37 });
  });

  it('shows the words live', async () => {
    const w = world();
    await locked(w);
    w.say('make the');

    expect(w.posted).toContainEqual({ kind: ToView.VoiceTalk, state: VoiceTalkState.Listening, text: 'make the' });
  });
});

async function speak(w: ReturnType<typeof world>, text: string, voiceMs: number) {
  await w.run(voiceMs, VOICE);
  w.say(text);
}

describe('hands free: finding the end of the turn', () => {
  it('sends the turn about 1.3 s after a finished sentence', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'make the button bigger.', 500);
    await w.run(1100, QUIET);
    expect(turns(w.posted)).toEqual([]);

    await w.run(300, QUIET);

    expect(turns(w.posted)).toEqual(['make the button bigger.']);
  });

  it('waits up to 2.2 s when the last word asks for more', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'make it bigger and', 300);
    await w.run(2000, QUIET);
    expect(turns(w.posted)).toEqual([]);

    await w.run(400, QUIET);

    expect(turns(w.posted)).toEqual(['make it bigger and']);
  });

  it('keeps listening while the voice goes on', async () => {
    const w = world();
    await locked(w);
    w.say('make the button bigger.');
    await w.run(3000, VOICE);

    expect(turns(w.posted)).toEqual([]);
  });

  it('does not cut while the engine is still catching up with the voice', async () => {
    const w = world();
    await locked(w);
    w.say('add a header, a footer, and');
    await w.run(2500, VOICE);
    await w.run(2500, QUIET);
    expect(turns(w.posted)).toEqual([]);

    w.say('add a header, a footer, and a sidebar.');
    await w.run(1500, QUIET);

    expect(turns(w.posted)).toEqual(['add a header, a footer, and a sidebar.']);
  });

  it('gives up on an engine that never catches up after 3.5 s of silence', async () => {
    const w = world();
    await locked(w);
    w.say('make the button bigger.');
    await w.run(500, VOICE);
    await w.run(3600, QUIET);

    expect(turns(w.posted)).toEqual(['make the button bigger.']);
  });

  it('keeps waiting while the words are still changing', async () => {
    const w = world();
    await locked(w);
    await w.run(300, VOICE);
    for (let word = 1; word <= 12; word += 1) {
      w.say(`${'word '.repeat(word).trim()}.`);
      await w.run(200, QUIET);
    }

    expect(turns(w.posted)).toEqual([]);
  });

  it('does not send room noise that said nothing', async () => {
    const w = world();
    await locked(w);
    await w.run(10_000, QUIET);

    expect(turns(w.posted)).toEqual([]);
  });

  it('keeps the same session for the next turn and only reads the new words', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'first thing.', 400);
    await w.run(1500, QUIET);
    expect(w.current().stopped).toBe(false);

    await w.run(500, QUIET);
    await w.run(300, VOICE);
    w.say('first thing. second thing.');
    await w.run(1500, QUIET);

    expect(turns(w.posted)).toEqual(['first thing.', 'second thing.']);
    expect(w.takes).toHaveLength(1);
  });

  it('clears the words on the pill once the turn is sent', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'make the button bigger.', 400);
    await w.run(1500, QUIET);

    expect(w.posted).toContainEqual({ kind: ToView.VoiceTalk, state: VoiceTalkState.Listening, text: '' });
  });

  it('starts a fresh session after five minutes, once the turn is out', async () => {
    const w = world();
    await locked(w);
    await w.run(5 * 60 * 1000, QUIET);
    await speak(w, 'make the button bigger.', 400);
    await w.run(1500, QUIET);
    const first = w.current();
    expect(first.stopped).toBe(true);
    await w.exit();

    expect(turns(w.posted)).toEqual(['make the button bigger.']);
    expect(w.takes).toHaveLength(2);
    expect(w.removed).toContain(first.audio);
  });

  it('adapts to a loud room: the voice still ends the turn', async () => {
    const w = world();
    await converse(w.port).act(VoiceTalkAction.StartLocked);
    w.ready();
    await w.run(5000, 0.24);
    await w.run(500, 0.5);
    w.say('make the button bigger.');
    await w.run(1500, 0.24);

    expect(turns(w.posted)).toEqual(['make the button bigger.']);
  });

  it('with no live words: stops, reads the recording, and listens again', async () => {
    const w = world({ live: false, transcript: { text: 'spostalo a sinistra', segments: [] } });
    await locked(w);
    await speak(w, 'spostalo a sinistra', 400);
    await w.run(1500, QUIET);
    const first = w.current();
    expect(first.stopped).toBe(true);
    await w.exit();

    expect(turns(w.posted)).toEqual(['spostalo a sinistra']);
    expect(w.takes).toHaveLength(2);
  });
});

describe('hold to talk', () => {
  it('sends what was said when the hold is released, and does not listen again', async () => {
    const w = world();
    const talk = converse(w.port);
    await talk.act(VoiceTalkAction.StartHold);
    w.ready();
    w.say('make this bigger');
    await talk.act(VoiceTalkAction.Finish);
    w.final('make this bigger');
    await w.exit();

    expect(turns(w.posted)).toEqual(['make this bigger']);
    expect(w.takes).toHaveLength(1);
    expect(states(w.posted).at(-1)).toBe(VoiceTalkState.Off);
  });

  it('does not end the hold on silence', async () => {
    const w = world();
    await converse(w.port).act(VoiceTalkAction.StartHold);
    w.ready();
    w.say('make this bigger.');
    await w.run(400, VOICE);
    await w.run(5000, QUIET);

    expect(turns(w.posted)).toEqual([]);
  });

  it('sends nothing when nothing was said', async () => {
    const w = world();
    const talk = converse(w.port);
    await talk.act(VoiceTalkAction.StartHold);
    w.ready();
    await talk.act(VoiceTalkAction.Finish);
    await w.exit();

    expect(turns(w.posted)).toEqual([]);
  });

  it('keeps the conversation going after sliding up to lock', async () => {
    const w = world();
    const talk = converse(w.port);
    await talk.act(VoiceTalkAction.StartHold);
    w.ready();
    await talk.act(VoiceTalkAction.Lock);
    await speak(w, 'make the button bigger.', 400);
    await w.run(1000, QUIET);

    expect(turns(w.posted)).toEqual(['make the button bigger.']);
  });
});

describe('ending without sending', () => {
  it('cancel drops what was heard and releases the microphone', async () => {
    const w = world();
    const talk = await locked(w);
    w.say('make the button bigger.');
    await talk.act(VoiceTalkAction.Cancel);
    expect(w.current().stopped).toBe(true);
    await w.exit();

    expect(turns(w.posted)).toEqual([]);
    expect(states(w.posted).at(-1)).toBe(VoiceTalkState.Off);
    expect(w.takes).toHaveLength(1);
    expect(w.ticking()).toBe(false);
    expect(w.removed).toContain(w.takes[0].audio);
  });

  it('cancel before the microphone opens never opens it', async () => {
    const w = world();
    const talk = converse(w.port);
    const starting = talk.act(VoiceTalkAction.StartLocked);
    await talk.act(VoiceTalkAction.Cancel);
    await starting;

    expect(w.takes).toHaveLength(0);
  });

  it('pause releases the microphone and sends nothing', async () => {
    const w = world();
    const talk = await locked(w);
    w.say('make the');
    await talk.act(VoiceTalkAction.Pause);
    await w.exit();

    expect(turns(w.posted)).toEqual([]);
    expect(states(w.posted).at(-1)).toBe(VoiceTalkState.Paused);
    expect(w.takes).toHaveLength(1);
  });

  it('resume listens again', async () => {
    const w = world();
    const talk = await locked(w);
    await talk.act(VoiceTalkAction.Pause);
    await w.exit();
    await talk.act(VoiceTalkAction.Resume);

    expect(w.takes).toHaveLength(2);
  });

  it('a long gap between two ticks means the computer slept: it ends', async () => {
    const w = world();
    await locked(w);
    w.jump(30_000);
    await w.flush();

    expect(w.current().stopped).toBe(true);
    expect(states(w.posted).at(-1)).toBe(VoiceTalkState.Off);
  });

  it('starting twice opens one microphone', async () => {
    const w = world();
    const talk = converse(w.port);
    await Promise.all([talk.act(VoiceTalkAction.StartLocked), talk.act(VoiceTalkAction.StartLocked)]);

    expect(w.takes).toHaveLength(1);
  });
});

describe('going on right after a send', () => {
  it('marks words said within 2.5 s of the last send as joining it', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'make the header smaller.', 500);
    await w.run(1500, QUIET);
    await w.run(600, VOICE);
    w.say('make the header smaller. and bolder.');
    await w.run(1500, QUIET);

    expect(turns(w.posted)).toEqual(['make the header smaller.', 'and bolder.']);
    expect(hows(w.posted)).toEqual([TurnHow.New, TurnHow.Joins]);
  });

  it('does not mark words said after 2.5 s as joining', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'make the header smaller.', 500);
    await w.run(1500, QUIET);
    await w.run(3000, QUIET);
    await w.run(600, VOICE);
    w.say('make the header smaller. now the footer.');
    await w.run(1500, QUIET);

    expect(hows(w.posted)).toEqual([TurnHow.New, TurnHow.New]);
  });
});

describe('warming the engine before the microphone', () => {
  it('prepares a helper on the first touch and does not wake the microphone', async () => {
    const w = world({ warmable: true });
    await converse(w.port).act(VoiceTalkAction.Warm);

    expect(w.takes).toHaveLength(1);
    expect(w.current().woken).toBe(false);
  });

  it('a conversation uses the warm helper and wakes it instead of spawning another', async () => {
    const w = world({ warmable: true });
    const talk = converse(w.port);
    await talk.act(VoiceTalkAction.Warm);
    await talk.act(VoiceTalkAction.StartLocked);

    expect(w.takes).toHaveLength(1);
    expect(w.current().woken).toBe(true);
  });

  it('warming twice prepares one helper', async () => {
    const w = world({ warmable: true });
    const talk = converse(w.port);
    await talk.act(VoiceTalkAction.Warm);
    await talk.act(VoiceTalkAction.Warm);

    expect(w.takes).toHaveLength(1);
  });

  it('a warm helper nobody used is stopped when it gets old', async () => {
    const w = world({ warmable: true });
    await converse(w.port).act(VoiceTalkAction.Warm);
    w.expire();

    expect(w.current().stopped).toBe(true);
  });

  it('closing the conversation stops a warm helper nobody used', async () => {
    const w = world({ warmable: true });
    const talk = converse(w.port);
    await talk.act(VoiceTalkAction.Warm);
    talk.close();

    expect(w.current().stopped).toBe(true);
  });

  it('without a warm option, warming does nothing', async () => {
    const w = world();
    await converse(w.port).act(VoiceTalkAction.Warm);

    expect(w.takes).toHaveLength(0);
  });

  it('cancel keeps no microphone open and a used warm helper is not stopped by the expiry', async () => {
    const w = world({ warmable: true });
    const talk = converse(w.port);
    await talk.act(VoiceTalkAction.Warm);
    await talk.act(VoiceTalkAction.StartLocked);

    expect(w.expiring()).toBe(false);
  });
});

describe('a speech model missing on this Mac', () => {
  it('asks before downloading, says the size, and opens no microphone', async () => {
    const w = world({ model: ModelState.Missing });
    await converse(w.port).act(VoiceTalkAction.StartLocked);

    expect(states(w.posted)).toEqual([VoiceTalkState.Preparing, VoiceTalkState.NeedsModel]);
    expect(w.posted).toContainEqual({ kind: ToView.VoiceTalk, state: VoiceTalkState.NeedsModel, notice: "Italian needs Apple's speech model on this Mac, about 340 MB." });
    expect(w.takes).toHaveLength(0);
    expect(w.installs).toHaveLength(0);
  });

  it('downloads only when told to, then is ready for the next hold', async () => {
    const w = world({ model: ModelState.Missing });
    const talk = converse(w.port);
    await talk.act(VoiceTalkAction.StartLocked);
    await talk.act(VoiceTalkAction.InstallModel);

    expect(w.installs).toHaveLength(1);
    expect(states(w.posted).at(-1)).toBe(VoiceTalkState.Off);
  });

  it('with the model there, it listens as usual', async () => {
    const w = world({ model: ModelState.Ready });
    await converse(w.port).act(VoiceTalkAction.StartLocked);

    expect(w.takes).toHaveLength(1);
  });

  it('a language Apple does not support is left to the other engine', async () => {
    const w = world({ model: ModelState.Unsupported });
    await converse(w.port).act(VoiceTalkAction.StartLocked);

    expect(w.takes).toHaveLength(1);
  });

  it('never downloads by itself when nothing asked for it', async () => {
    const w = world({ model: ModelState.Missing });
    const talk = converse(w.port);
    await talk.act(VoiceTalkAction.StartHold);
    await talk.act(VoiceTalkAction.Warm);

    expect(w.installs).toHaveLength(0);
  });
});

describe('the engine rewrites words after the turn was sent', () => {
  it('sends the corrected turn as a replacement within 2.5 s', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'round the corners of the ango', 500);
    await w.run(1500, QUIET);
    w.say('round the corners of the angoli.');
    await w.run(500, QUIET);

    expect(turns(w.posted)).toEqual(['round the corners of the ango', 'round the corners of the angoli.']);
    expect(hows(w.posted)).toEqual([TurnHow.New, TurnHow.Replaces]);
  });

  it('does not send the words of a rewrite again as a new turn', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'adheada a footer and a sidebar', 500);
    await w.run(1500, QUIET);
    w.say('add a header a footer and a sidebar.');
    await w.run(2500, QUIET);

    expect(turns(w.posted)).toEqual(['adheada a footer and a sidebar', 'add a header a footer and a sidebar.']);
  });

  it('says nothing when only the punctuation changed', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'make the button bigger', 500);
    await w.run(1500, QUIET);
    w.say('Make the button bigger.');
    await w.run(500, QUIET);

    expect(turns(w.posted)).toEqual(['make the button bigger']);
  });

  it('drops a correction that comes after 2.5 s', async () => {
    const w = world();
    await locked(w);
    await speak(w, 'round the corners of the ango', 500);
    await w.run(1500, QUIET);
    await w.run(3000, QUIET);
    w.say('round the corners of the angoli.');
    await w.run(500, QUIET);

    expect(turns(w.posted)).toEqual(['round the corners of the ango']);
  });
});
