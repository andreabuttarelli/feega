import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { routineHost } from './host';
import { rowOf } from './rows';
import { ROUTINES_DIR } from './store';

const NOW = Date.UTC(2026, 11, 29, 8);

async function shown(schedule: string) {
  const root = await mkdtemp(join(tmpdir(), 'routines-'));
  await mkdir(join(root, ROUTINES_DIR), { recursive: true });
  await writeFile(join(root, ROUTINES_DIR, 'morning.json'), JSON.stringify({ name: 'Morning check', enabled: false, trigger: { kind: 'cron', schedule }, agent: 'designer', prompt: 'Look.' }));
  const host = routineHost({ root: () => root, wake: () => ({}) as never, ask: async () => undefined, now: () => NOW });
  await host.setEnabled('morning', true);

  return rowOf((await host.list())[0]);
}

describe('a routine just switched on', () => {
  it('says when it runs next before the clock has ticked', async () => {
    expect((await shown('0 9 * * *')).next).toBeGreaterThan(NOW);
  });

  it('calls Monday to Friday every weekday', async () => {
    expect((await shown('0 9 * * 1-5')).trigger).toMatch(/^Every weekday at \d\d:00$/);
  });

  it('runs on the model of Feego', async () => {
    expect((await shown('0 9 * * *')).model).toBe("Feego's model");
  });
});
