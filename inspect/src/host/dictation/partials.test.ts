import { describe, expect, it } from 'vitest';
import { HelperEventKind } from './dictation-events';
import { partialsOf } from './partials';

function rig() {
  const shown: string[] = [];
  const streamed: string[] = [];
  let unstreamed = 0;
  const partials = partialsOf((audio) => (streamed.push(audio), () => void unstreamed++), (text) => void shown.push(text));

  return { partials, shown, streamed, unstreamed: () => unstreamed };
}

const text = (value: string, final = false) => ({ kind: HelperEventKind.Text as const, text: value, final, segments: [] });

describe('live partial text while recording', () => {
  it('shows the text the helper streams and leaves Whisper alone', () => {
    const t = rig();
    t.partials.heard({ kind: HelperEventKind.Ready, live: true }, '/a.caf');
    t.partials.heard(text('make it'), '/a.caf');
    t.partials.heard(text('make it bigger'), '/a.caf');

    expect(t.shown).toEqual(['make it', 'make it bigger']);
    expect(t.streamed).toEqual([]);
  });

  it('runs the Whisper pass when the helper only records', () => {
    const t = rig();
    t.partials.heard({ kind: HelperEventKind.Ready, live: false }, '/a.caf');

    expect(t.streamed).toEqual(['/a.caf']);
  });

  it('does not show a final text as a partial', () => {
    const t = rig();
    t.partials.heard({ kind: HelperEventKind.Ready, live: true }, '/a.caf');
    t.partials.heard(text('done', true), '/a.caf');

    expect(t.shown).toEqual([]);
  });

  it('stops the Whisper pass when the recording ends', () => {
    const t = rig();
    t.partials.heard({ kind: HelperEventKind.Ready, live: false }, '/a.caf');
    t.partials.end();

    expect(t.unstreamed()).toBe(1);
  });
});
