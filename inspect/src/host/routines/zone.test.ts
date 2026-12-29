import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nextText } from './compose';
import { routineHost } from './host';
import { TriggerKind, type Routine } from './routine';

const NOON_UTC = Date.parse('2026-12-29T12:00:00Z');

async function project() {
  const root = await mkdtemp(join(tmpdir(), 'zone-'));
  await mkdir(join(root, '.feega/routines'), { recursive: true });
  await writeFile(join(root, '.feega/routines/morning.json'), JSON.stringify({ name: 'Morning', enabled: true, trigger: { kind: 'cron', schedule: '0 9 * * *' }, agent: 'designer', prompt: 'Check', scope: ['/'] }));

  return routineHost({ root: () => root, wake: () => ({}) as never, ask: async () => undefined, now: () => NOON_UTC });
}

describe('a schedule read in the person time zone', () => {
  it.each([
    ['Europe/Rome', '2026-12-30T08:00:00Z'],
    ['America/New_York', '2026-12-29T14:00:00Z']
  ])('runs at nine in %s, also when the machine kept another time', async (zone, at) => {
    const routines = await project();
    await routines.tick();

    await routines.zoned(zone);

    expect((await routines.list())[0].next).toBe(Date.parse(at));
  });

  it('keeps the time it had when the zone is not one', async () => {
    const routines = await project();
    await routines.zoned('UTC');

    await routines.zoned('Mars/Base');

    expect((await routines.list())[0].next).toBe(Date.parse('2026-12-30T09:00:00Z'));
  });

  it('keeps the first person time when a colleague elsewhere opens the project', async () => {
    const routines = await project();
    await routines.zoned('Europe/Rome');

    await routines.zoned('Asia/Tokyo');
    await routines.tick();

    expect((await routines.list())[0].next).toBe(Date.parse('2026-12-30T08:00:00Z'));
  });

  it('keeps the person time when a routine is switched back on', async () => {
    const routines = await project();
    await routines.zoned('America/New_York');
    await routines.setEnabled('morning', false);

    await routines.setEnabled('morning', true);

    expect((await routines.list())[0].next).toBe(Date.parse('2026-12-29T14:00:00Z'));
  });
});

describe('the next run Feego tells the person', () => {
  it('is in their zone, not the machine one', () => {
    const daily = { trigger: { kind: TriggerKind.Cron, schedule: '0 9 * * *' } } as Routine;

    expect(nextText(daily, NOON_UTC, 'Europe/Rome')).toBe('Wed 30 Dec 09:00');
    expect(nextText(daily, NOON_UTC, 'America/New_York')).toBe('Tue 29 Dec 09:00');
  });
});
