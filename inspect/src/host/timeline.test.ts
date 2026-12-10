import { describe, expect, it } from 'vitest';
import { timeline, TimelineMode } from './timeline';

describe('timeline', () => {
  it('stays silent unless debugging is on', () => {
    const lines: string[] = [];
    const time = timeline((line) => lines.push(line), TimelineMode.Hidden);
    time.mark('plan');
    time.done('started');
    expect(lines).toEqual([]);
  });

  it('prints the marks when debugging is on', () => {
    const lines: string[] = [];
    const time = timeline((line) => lines.push(line), TimelineMode.Shown);
    time.mark('plan');
    time.done('started');
    expect(lines[0]).toMatch(/^feega timeline \(started\): plan \d+ms, total \d+ms/);
  });
});
