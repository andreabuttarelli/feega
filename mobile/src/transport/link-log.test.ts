import { describe, expect, it } from 'vitest';
import { LINES_KEPT, linkLog } from './link-log';

describe('the connection log', () => {
  it('keeps the last events with their time and reason, across a restart', () => {
    let saved = '';
    let now = 0;
    const store = { read: async () => saved, write: async (text: string) => void (saved = text) };
    const log = linkLog(store, () => now);

    for (now = 0; now < LINES_KEPT + 5; now++) {
      log.note('closed', `code 1006 ${now}`);
    }

    expect(log.lines()).toHaveLength(LINES_KEPT);
    expect(log.lines().at(-1)).toBe(`${new Date(LINES_KEPT + 4).toISOString()} closed code 1006 ${LINES_KEPT + 4}`);
    expect(saved.split('\n')).toHaveLength(LINES_KEPT);
  });

  it('brings back what was kept before the app closed', async () => {
    const log = linkLog({ read: async () => 'old line', write: async () => undefined }, () => 0);
    log.note('connected');
    await log.restore();

    expect(log.lines()).toEqual(['old line', `${new Date(0).toISOString()} connected`]);
  });
});
