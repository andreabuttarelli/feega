import { describe, expect, it } from 'vitest';
import { DictationState, ToView, type ViewMessage } from '../../messages';
import { dictation, type Helper } from './dictation';
import { HelperError, HelperEventKind, type HelperEvent } from './dictation-events';
import type { Transcript } from './whisper';

function rig(readiness = DictationState.Ready, transcript: Transcript | null = { text: 'sposta questo up', segments: [] }) {
  const posted: ViewMessage[] = [];
  const stops: number[] = [];
  const transcribed: string[] = [];
  const streamed: string[] = [];
  let streamStops = 0;
  let partial: (text: string) => void = () => undefined;
  let emit: (event: HelperEvent) => void = () => undefined;
  const helper: Helper = { stop: () => void stops.push(1) };
  const d = dictation({
    readiness: async () => readiness,
    recordingPath: () => '/tmp/take.caf',
    spawn: async (on) => {
      emit = on;
      return helper;
    },
    transcribe: async (audio) => (transcribed.push(audio), transcript),
    stream: (audio, on) => (streamed.push(audio), (partial = on), () => void streamStops++),
    post: (message) => void posted.push(message)
  });
  const states = () => posted.map((m) => (m.kind === ToView.Dictation ? m.state : null));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  return { d, posted, stops, states, transcribed, settle, streamed, streamStops: () => streamStops, speak: (text: string) => partial(text), emit: (event: HelperEvent) => emit(event) };
}

describe('dictation on the host', () => {
  it('hides the button where the recognizer cannot run', async () => {
    const t = rig(DictationState.Unavailable);
    await t.d.probe();
    expect(t.states()).toEqual([DictationState.Unavailable]);
  });

  it('keeps the button, asking for setup, where voice is not ready yet', async () => {
    const t = rig(DictationState.NeedsSetup);
    await t.d.probe();
    expect(t.states()).toEqual([DictationState.NeedsSetup]);
  });

  it('offers the button where it can', async () => {
    const t = rig();
    await t.d.probe();
    expect(t.states()).toEqual([DictationState.Ready]);
  });

  it('records, then transcribes the whole recording with no language given', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });
    t.emit({ kind: HelperEventKind.Level, level: 0.5 });
    t.d.stop();
    t.emit({ kind: HelperEventKind.Exit });
    await t.settle();

    expect(t.transcribed).toEqual(['/tmp/take.caf']);
    expect(t.posted).toEqual([
      { kind: ToView.Dictation, state: DictationState.Preparing },
      { kind: ToView.Dictation, state: DictationState.Listening },
      { kind: ToView.Dictation, state: DictationState.Listening, level: 0.5 },
      { kind: ToView.Dictation, state: DictationState.Transcribing },
      { kind: ToView.Dictation, state: DictationState.Ready, text: 'sposta questo up', final: true }
    ]);
  });

  it('says so when the transcription fails', async () => {
    const t = rig(DictationState.Ready, null);
    await t.d.start();
    t.emit({ kind: HelperEventKind.Exit });
    await t.settle();

    expect(t.states().at(-1)).toBe(DictationState.Failed);
  });

  it('says so when the permission is denied, without transcribing', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Error, code: HelperError.Denied });
    t.emit({ kind: HelperEventKind.Exit });
    await t.settle();

    expect(t.states().at(-1)).toBe(DictationState.Denied);
    expect(t.transcribed).toEqual([]);
  });

  it('stop asks the helper to finish and keeps listening until it does', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });
    t.d.stop();
    expect(t.stops).toEqual([1]);
    expect(t.states().at(-1)).toBe(DictationState.Listening);
  });

  it('a second start while listening does nothing', async () => {
    const t = rig();
    await t.d.start();
    await t.d.start();
    expect(t.states()).toEqual([DictationState.Preparing]);
  });

  it('reports a failure when the helper cannot start', async () => {
    const posted: ViewMessage[] = [];
    const d = dictation({ readiness: async () => DictationState.Ready, recordingPath: () => '/tmp/x.caf', spawn: async () => Promise.reject(new Error('no compiler')), transcribe: async () => null, stream: () => () => undefined, post: (m) => void posted.push(m) });
    await d.start();
    expect(posted.at(-1)).toEqual({ kind: ToView.Dictation, state: DictationState.Failed });
  });

  it('shows the words while they are spoken', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });
    t.speak('sposta questo');

    expect(t.streamed).toEqual(['/tmp/take.caf']);
    expect(t.posted.at(-1)).toEqual({ kind: ToView.Partial, text: 'sposta questo' });
  });

  it('stops reading the recording once the helper is done, before the final pass', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Ready, live: false });
    t.emit({ kind: HelperEventKind.Exit });

    expect(t.streamStops()).toBe(1);
  });

  it('shows the text the helper recognises while it records, with no Whisper pass', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Ready, live: true });
    t.emit({ kind: HelperEventKind.Text, text: 'sposta questo', final: false, segments: [] });

    expect(t.streamed).toEqual([]);
    expect(t.posted.at(-1)).toEqual({ kind: ToView.Partial, text: 'sposta questo' });
  });
});
