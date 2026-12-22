import { describe, expect, it } from 'vitest';
import { Channel, frameAt, STILL_FRAME } from './timeline';

describe('hero timeline', () => {
  it('ends where it starts, so the loop is seamless', () => {
    expect(frameAt(1)).toEqual(frameAt(0));
  });

  it('starts with every channel at rest', () => {
    expect(Object.values(frameAt(0)).every((value) => value === 0)).toBe(true);
  });

  it('shows the fix without the camera or the swipe card in the still frame', () => {
    expect(STILL_FRAME[Channel.Fix]).toBe(1);
    expect(STILL_FRAME[Channel.Reply]).toBe(1);
    expect(STILL_FRAME[Channel.Zoom]).toBe(0);
    expect(STILL_FRAME[Channel.Deck]).toBe(0);
  });
});
