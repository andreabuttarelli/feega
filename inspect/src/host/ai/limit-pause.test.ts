import { expect, it } from 'vitest';
import { MAX_LIMIT_TRIES, pauseAfter, resetOf } from './limit-pause';

const NOW = new Date(2027, 0, 2, 12, 0).getTime();
const MINUTE = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

it('reads the reset time each agent gives', () => {
  const later = NOW + 90 * MINUTE;

  expect(resetOf(`Claude AI usage limit reached|${later / 1000}`, [], NOW)).toBe(later);
  expect(resetOf("You've hit your limit · resets 3pm (Europe/Rome)", [], NOW)).toBe(new Date(2027, 0, 2, 15, 0).getTime());
  expect(resetOf("You've hit your limit · resets 9:30am", [], NOW)).toBe(new Date(2027, 0, 3, 9, 30).getTime());
  expect(resetOf("You've hit your weekly limit · resets Jan 5 at 3pm", [], NOW)).toBe(new Date(2027, 0, 5, 15, 0).getTime());
  expect(resetOf("You've hit your usage limit. Try again in 1 day 2 hours 5 minutes.", [], NOW)).toBe(NOW + (26 * 60 + 5) * MINUTE);
  expect(resetOf('Rate limit reached. Please try again in 20s.', [], NOW)).toBe(NOW + 20_000);
});

it('waits for every full window of the plan, and ignores windows with room or already over', () => {
  const windows = [
    { percent: 100, resetsAt: iso(NOW + 60 * MINUTE) },
    { percent: 100, resetsAt: iso(NOW + 300 * MINUTE) },
    { percent: 40, resetsAt: iso(NOW + 900 * MINUTE) },
    { percent: 100, resetsAt: iso(NOW - MINUTE) },
    { percent: 100, group: 'Opus weekly', resetsAt: iso(NOW + 800 * MINUTE) }
  ];

  expect(resetOf('429 rate limit exceeded', windows, NOW)).toBe(NOW + 300 * MINUTE);
  expect(resetOf('429 rate limit exceeded', windows.slice(4), NOW)).toBe(NOW + 800 * MINUTE);
  expect(resetOf('429 rate limit exceeded', [], NOW)).toBeNull();
});

it('waits longer each time when no reset is known, then stops', () => {
  const waits = Array.from({ length: MAX_LIMIT_TRIES }, (_, tries) => pauseAfter(tries, null, NOW).until! - NOW);

  expect(waits).toEqual([...waits].sort((a, b) => a - b));
  expect(new Set(waits).size).toBe(waits.length);
  expect(pauseAfter(MAX_LIMIT_TRIES, null, NOW).until).toBeNull();
  expect(pauseAfter(MAX_LIMIT_TRIES, NOW + MINUTE, NOW)).toMatchObject({ known: true });
});
