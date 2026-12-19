import { describe, expect, it } from 'vitest';
import { TalkState, ToView, type ViewMessage } from '../../messages';
import { TalkKind } from '../../talk/timeline';
import { HelperEventKind, type HelperEvent } from '../dictation/dictation-events';
import { EngineFailure, FailureKind } from '../dictation/engine-order';
import { talkHost } from './talk-host';

function rig(heardAs: 'speech' | 'engine-down' | 'throws' | 'blocked' = 'speech') {
  const posted: ViewMessage[] = [];
  const files = new Map<string, string>();
  const removed: string[] = [];
  const spawned: { recordTo: string }[] = [];
  const transcribed: string[] = [];
  const stops: number[] = [];
  const streamed: string[] = [];
  let streamStops = 0;
  let partial: (text: string) => void = () => undefined;
  let emit: (event: HelperEvent) => void = () => undefined;
  const host = talkHost({
    root: () => '/project',
    audioFile: 'audio.caf',
    clock: () => new Date('2026-12-18T10:15:00Z'),
    transcribe: async (audio) => (transcribed.push(audio), heardAs === 'blocked' ? Promise.reject(new EngineFailure(FailureKind.Permission, 'Apple speech: denied')) : heardAs === 'throws' ? Promise.reject(new Error('boom')) : heardAs === 'engine-down' ? null : { text: 'make this one bigger', segments: [{ text: 'make this one bigger', t: 2000, d: 1500 }] }),
    stream: (audio, on) => (streamed.push(audio), (partial = on), () => void streamStops++),
    spawn: async (on, recordTo) => {
      spawned.push({ recordTo });
      emit = on;
      return { stop: () => void stops.push(1) };
    },
    files: { ensure: async () => undefined, write: async (path, text) => void files.set(path, text), remove: async (path) => void removed.push(path) },
    post: (message) => void posted.push(message)
  });

  return { host, streamed, streamStops: () => streamStops, speak: (text: string) => partial(text), posted, files, removed, spawned, transcribed, stops, emit: (event: HelperEvent) => emit(event), states: () => posted.map((m) => (m.kind === ToView.Talk ? m.state : null)) };
}

const heardSelection = { t: 1500, kind: TalkKind.Select as const, source: 'src/Hero.svelte:12', label: 'h1 Plan your launch' };

describe('a talk on the host', () => {
  it('records the audio into its own folder, with no language chosen', async () => {
    const t = rig();
    await t.host.start();

    expect(t.spawned).toEqual([{ recordTo: '/project/.feega/talks/2026-12-18-101500/audio.caf' }]);
    expect(t.files.get('/project/.feega/talks/.gitignore')).toBe('*\n');
  });

  it('says it is recording once the microphone is live', async () => {
    const t = rig();
    await t.host.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });

    expect(t.states()).toEqual([TalkState.Preparing, TalkState.Recording]);
  });

  it('shows the text the helper recognises while recording, with no Whisper pass', async () => {
    const t = rig();
    await t.host.start();
    t.emit({ kind: HelperEventKind.Ready, live: true });
    t.emit({ kind: HelperEventKind.Text, text: 'make this', final: false, segments: [] });

    expect(t.streamed).toEqual([]);
    expect(t.posted.at(-1)).toEqual({ kind: ToView.Partial, text: 'make this' });
  });

  it('on stop, stores the timeline and the transcript and hands one message over', async () => {
    const t = rig();
    await t.host.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });
    t.host.stop([heardSelection]);
    t.emit({ kind: HelperEventKind.Exit });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(t.stops).toEqual([1]);
    expect(t.transcribed).toEqual(['/project/.feega/talks/2026-12-18-101500/audio.caf']);
    const saved = JSON.parse(t.files.get('/project/.feega/talks/2026-12-18-101500/timeline.json')!);
    expect(saved.events).toEqual([heardSelection]);
    expect(saved.transcript).toBe('make this one bigger');
    const done = t.posted.find((m) => m.kind === ToView.TalkDone);
    expect(done).toMatchObject({ kind: ToView.TalkDone, id: '2026-12-18-101500' });
    expect(done && done.kind === ToView.TalkDone && done.text).toContain('selection then: h1 Plan your launch (src/Hero.svelte:12)');
  });

  it.each([['engine-down', TalkState.NotReady, undefined], ['throws', TalkState.Unheard, 'boom'], ['blocked', TalkState.Denied, undefined]] as const)('tells the user why, and sends nothing, when the words cannot be read (%s)', async (heardAs, state, detail) => {
    const t = rig(heardAs);
    await t.host.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });
    t.host.stop([]);
    t.emit({ kind: HelperEventKind.Exit });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(t.posted.some((m) => m.kind === ToView.TalkDone)).toBe(false);
    expect(t.states().at(-1)).toBe(state);
    expect((t.posted.at(-1) as { detail?: string }).detail).toBe(detail);
  });

  it('cancel throws the recording away and sends nothing', async () => {
    const t = rig();
    await t.host.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });
    t.host.cancel();
    t.emit({ kind: HelperEventKind.Exit });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(t.removed).toEqual(['/project/.feega/talks/2026-12-18-101500']);
    expect(t.posted.some((m) => m.kind === ToView.TalkDone)).toBe(false);
    expect(t.states().at(-1)).toBe(TalkState.Idle);
  });

  it('reports a failure when the helper cannot start', async () => {
    const posted: ViewMessage[] = [];
    const host = talkHost({
      root: () => '/p',
      clock: () => new Date(),
      transcribe: async () => null,
      stream: () => () => undefined,
      spawn: async () => Promise.reject(new Error('no compiler')),
      files: { ensure: async () => undefined, write: async () => undefined, remove: async () => undefined },
      post: (m) => void posted.push(m)
    });
    await host.start();

    expect(posted.at(-1)).toMatchObject({ kind: ToView.Talk, state: TalkState.Failed });
  });

  it('shows the words while they are spoken', async () => {
    const t = rig();
    await t.host.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });
    t.speak('make this');

    expect(t.streamed).toEqual(['/project/.feega/talks/2026-12-18-101500/audio.caf']);
    expect(t.posted.at(-1)).toEqual({ kind: ToView.Partial, text: 'make this' });
  });

  it('stops reading the recording once the helper is done', async () => {
    const t = rig();
    await t.host.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });
    t.host.stop([]);
    t.emit({ kind: HelperEventKind.Exit });

    expect(t.streamStops()).toBe(1);
  });
});
