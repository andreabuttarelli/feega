import { describe, expect, it } from 'vitest';
import { DictationState, ToView, type ViewMessage } from '../../messages';
import { dictation, type Helper } from './dictation';
import { HelperError, HelperEventKind, type HelperEvent } from './dictation-events';

function rig(supported = true) {
  const posted: ViewMessage[] = [];
  const stops: number[] = [];
  let emit: (event: HelperEvent) => void = () => undefined;
  let locale = '';
  let language = 'it-IT';
  const helper: Helper = { stop: () => void stops.push(1) };
  const d = dictation({
    supported: async () => supported,
    language: () => language,
    spawn: async (wanted, on) => {
      locale = wanted;
      emit = on;
      return helper;
    },
    post: (message) => void posted.push(message)
  });
  const states = () => posted.map((m) => (m.kind === ToView.Dictation ? m.state : null));
  return { d, posted, stops, states, emit: (event: HelperEvent) => emit(event), locale: () => locale, choose: (next: string) => void (language = next) };
}

describe('dictation on the host', () => {
  it('hides the button where the helper cannot run', async () => {
    const t = rig(false);
    await t.d.probe();
    expect(t.states()).toEqual([DictationState.Unavailable]);
  });

  it('offers the button where it can', async () => {
    const t = rig();
    await t.d.probe();
    expect(t.states()).toEqual([DictationState.Ready]);
  });

  it('listens in the system locale and streams the text', async () => {
    const t = rig();
    await t.d.start();
    expect(t.locale()).toBe('it-IT');
    t.emit({ kind: HelperEventKind.Ready });
    t.emit({ kind: HelperEventKind.Level, level: 0.5 });
    t.emit({ kind: HelperEventKind.Text, text: 'ciao', final: false });
    expect(t.posted).toEqual([
      { kind: ToView.Dictation, state: DictationState.Preparing, language: 'it-IT' },
      { kind: ToView.Dictation, state: DictationState.Listening, language: 'it-IT' },
      { kind: ToView.Dictation, state: DictationState.Listening, level: 0.5, language: 'it-IT' },
      { kind: ToView.Dictation, state: DictationState.Listening, text: 'ciao', final: false, language: 'it-IT' }
    ]);
  });

  it('listens in the language chosen when it starts, never a cached one', async () => {
    const t = rig();
    t.choose('fr-FR');
    await t.d.start();
    expect(t.locale()).toBe('fr-FR');
  });

  it('tells the view which language it listens in', async () => {
    const t = rig();
    t.choose('de-DE');
    await t.d.probe();
    expect(t.posted).toEqual([{ kind: ToView.Dictation, state: DictationState.Ready, language: 'de-DE' }]);
  });

  it('goes back to ready when the helper exits', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Ready });
    t.emit({ kind: HelperEventKind.Exit });
    expect(t.states().at(-1)).toBe(DictationState.Ready);
  });

  it('says so when the permission is denied', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Error, code: HelperError.Denied });
    t.emit({ kind: HelperEventKind.Exit });
    expect(t.states().at(-1)).toBe(DictationState.Denied);
  });

  it('hides the button when the language has no on-device model', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Error, code: HelperError.Unavailable });
    t.emit({ kind: HelperEventKind.Exit });
    expect(t.states().at(-1)).toBe(DictationState.Unavailable);
  });

  it('stop asks the helper to finish and keeps listening until it does', async () => {
    const t = rig();
    await t.d.start();
    t.emit({ kind: HelperEventKind.Ready });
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
    const d = dictation({ supported: async () => true, language: () => 'en-US', spawn: async () => Promise.reject(new Error('no compiler')), post: (m) => void posted.push(m) });
    await d.start();
    expect(posted.at(-1)).toEqual({ kind: ToView.Dictation, state: DictationState.Failed, language: 'en-US' });
  });
});
