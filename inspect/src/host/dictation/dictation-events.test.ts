import { describe, expect, it } from 'vitest';
import { HelperEventKind, ModelState, helperEventOf } from './dictation-events';

describe('reading the helper output', () => {
  it('reads partial and final text', () => {
    expect(helperEventOf('{"event":"text","text":"ciao","final":false}')).toEqual({ kind: HelperEventKind.Text, text: 'ciao', final: false, segments: [] });
    expect(helperEventOf('{"event":"text","text":"ciao a tutti","final":true}')).toEqual({ kind: HelperEventKind.Text, text: 'ciao a tutti', final: true, segments: [] });
  });

  it('reads the level, the pid and the error code', () => {
    expect(helperEventOf('{"event":"level","v":0.4}')).toEqual({ kind: HelperEventKind.Level, level: 0.4 });
    expect(helperEventOf('{"event":"pid","pid":42}')).toEqual({ kind: HelperEventKind.Pid, pid: 42 });
    expect(helperEventOf('{"event":"error","code":"denied"}')).toEqual({ kind: HelperEventKind.Error, code: 'denied' });
  });

  it('says whether the helper recognises speech while it records', () => {
    expect(helperEventOf('{"event":"ready","live":true}')).toEqual({ kind: HelperEventKind.Ready, live: true });
    expect(helperEventOf('{"event":"ready","live":false}')).toEqual({ kind: HelperEventKind.Ready, live: false });
    expect(helperEventOf('{"event":"ready"}')).toEqual({ kind: HelperEventKind.Ready, live: false });
  });

  it('reads a helper that waits for the microphone, and the state of a speech model', () => {
    expect(helperEventOf('{"event":"warm","live":true}')).toEqual({ kind: HelperEventKind.Warm, live: true });
    expect(helperEventOf('{"event":"model","state":"missing"}')).toEqual({ kind: HelperEventKind.Model, state: ModelState.Missing });
    expect(helperEventOf('{"event":"model","state":"nonsense"}')).toBeNull();
  });

  it('reads which Apple engine the helper picked', () => {
    expect(helperEventOf('{"event":"engine","name":"analyzer"}')).toEqual({ kind: HelperEventKind.Engine, name: 'analyzer' });
    expect(helperEventOf('{"event":"engine"}')).toBeNull();
  });

  it('ignores noise that is not an event', () => {
    expect(helperEventOf('warning: something')).toBeNull();
    expect(helperEventOf('{"event":"unknown"}')).toBeNull();
    expect(helperEventOf('{"event":"text"}')).toBeNull();
  });
});
