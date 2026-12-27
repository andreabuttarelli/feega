import { describe, expect, it } from 'vitest';
import { activityOf } from './voice-activity';

const STEP_MS = 100;

function feed(levels: number[], from = 0) {
  const activity = activityOf();
  let last = { speaking: false, silentMs: 0, spoke: false };
  levels.forEach((level, index) => {
    last = activity.push(level, from + index * STEP_MS);
  });

  return last;
}

const run = (level: number, count: number) => Array<number>(count).fill(level);

describe('telling a voice from the room', () => {
  it('a quiet room is not speech', () => {
    expect(feed(run(0.02, 20)).spoke).toBe(false);
  });

  it('a voice over a quiet room is speech', () => {
    const last = feed([...run(0.02, 10), ...run(0.4, 5)]);

    expect(last.speaking).toBe(true);
    expect(last.spoke).toBe(true);
  });

  it('counts the silence since the voice stopped', () => {
    const last = feed([...run(0.02, 10), ...run(0.4, 5), ...run(0.02, 9)]);

    expect(last.speaking).toBe(false);
    expect(last.silentMs).toBe(9 * STEP_MS);
  });

  it('a short gap between words restarts the count', () => {
    const last = feed([...run(0.02, 10), ...run(0.4, 5), ...run(0.02, 4), ...run(0.4, 3), ...run(0.02, 2)]);

    expect(last.silentMs).toBe(2 * STEP_MS);
  });

  it('a loud room stops counting as speech once it settles', () => {
    const last = feed(run(0.15, 160));

    expect(last.speaking).toBe(false);
  });

  it('a voice over a loud room is still speech', () => {
    const last = feed([...run(0.15, 50), ...run(0.6, 4)]);

    expect(last.speaking).toBe(true);
  });

  it('a voice only twice as loud as a noisy room is still speech', () => {
    expect(feed([...run(0.24, 60), ...run(0.5, 4)]).speaking).toBe(true);
  });

  it('learns a loud room from its first second', () => {
    expect(feed([...run(0.24, 12), ...run(0.24, 3)]).speaking).toBe(false);
  });

  it('a long stretch of speech does not raise the bar over a noisy room', () => {
    const talking = Array.from({ length: 30 }, (_, index) => (index % 2 ? 0.3 : 0.5));

    expect(feed([...run(0.24, 60), ...talking, 0.5]).speaking).toBe(true);
  });

  it('a room that gets louder slowly is not speech', () => {
    const rising = Array.from({ length: 100 }, (_, index) => 0.02 + index * 0.0008);

    expect(feed(rising).speaking).toBe(false);
  });

  it('measures idle time from the start when nobody speaks', () => {
    expect(feed(run(0.02, 31)).silentMs).toBe(30 * STEP_MS);
  });
});
