import { describe, expect, it } from 'vitest';
import { HelperEventKind, helperEventOf } from './dictation-events';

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

  it('ignores noise that is not an event', () => {
    expect(helperEventOf('warning: something')).toBeNull();
    expect(helperEventOf('{"event":"unknown"}')).toBeNull();
    expect(helperEventOf('{"event":"text"}')).toBeNull();
  });
});
