import { describe, expect, it } from 'vitest';
import { talkMessage, type TalkInput } from './talk-message';
import { TalkKind } from './timeline';

const base: TalkInput = {
  id: '2026-12-18-101500',
  seconds: 42,
  transcript: 'make this one bigger and move that one up',
  segments: [
    { text: 'make this one bigger', t: 2000, d: 1500 },
    { text: 'and move that one up', t: 6000, d: 1800 }
  ],
  events: [
    { t: 1500, kind: TalkKind.Select, source: 'src/Hero.svelte:12', label: 'h1 Plan your launch' },
    { t: 5500, kind: TalkKind.Select, source: 'src/Cta.svelte:4', label: 'button Get started' },
    { t: 5800, kind: TalkKind.Camera, x: 10, y: 20, zoom: 1.5 }
  ]
};

describe('the message sent to the Designer', () => {
  it('maps "this one" to the selection at that moment', () => {
    const lines = talkMessage(base).split('\n');
    const first = lines.findIndex((line) => line.includes('make this one bigger'));
    const second = lines.findIndex((line) => line.includes('and move that one up'));

    expect(lines[first]).toContain('[0:02]');
    expect(lines[first + 1]).toContain('h1 Plan your launch (src/Hero.svelte:12)');
    expect(lines[second]).toContain('[0:06]');
    expect(lines[second + 1]).toContain('button Get started (src/Cta.svelte:4)');
  });

  it('lists what else happened while each sentence was said', () => {
    expect(talkMessage(base)).toContain('0:05 camera x 10 y 20 zoom 1.5');
  });

  it('points at the stored recording and names the Designer role', () => {
    const text = talkMessage(base);

    expect(text).toContain('.feega/talks/2026-12-18-101500/');
    expect(text).toContain('feega_message_agent');
  });

  it('falls back to the plain transcript and the whole timeline without segments', () => {
    const text = talkMessage({ ...base, segments: [] });

    expect(text).toContain('make this one bigger and move that one up');
    expect(text).toContain('0:01 selected h1 Plan your launch (src/Hero.svelte:12)');
  });

  it('says so when nothing was heard', () => {
    expect(talkMessage({ ...base, transcript: '', segments: [] })).toContain('No speech was recognised');
  });
});
