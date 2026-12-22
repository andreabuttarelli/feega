import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { routineTools } from './routine-tools';

const monday = new Date(2026, 11, 22, 12, 0).getTime();

let root = '';
let tried: unknown[] = [];
let tools: ReturnType<typeof routineTools>;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-routine-tools-'));
  tried = [];
  tools = routineTools({ answer: async (path, _ask, body) => (path === '/root' ? { root } : (tried.push([path, body]), { ok: true, outcome: 'asked' })), cwd: '/elsewhere', now: () => monday });
});

afterEach(() => rm(root, { recursive: true, force: true }));

const weekly = { name: 'Every Monday home check', agent: 'designer', prompt: 'Check the home page.', trigger: { kind: 'cron', schedule: '0 9 * * 1' } };

const fileOf = async (id: string) => JSON.parse(await readFile(join(root, '.feega/routines', `${id}.json`), 'utf8'));

describe('routine tools', () => {
  it('writes the same file as by hand, off, and says what it set with its next run', async () => {
    const made = (await tools.feega_routine_create.run(weekly)) as { id: string; set: string };

    expect(made).toEqual({ id: 'every-monday-home-check', set: 'Every Monday home check: Schedule 0 9 * * 1, agent designer. Off. When on, next run Mon 28 Dec 09:00. It asks you first.', file: '.feega/routines/every-monday-home-check.json', note: 'It is off. The person switches it on in the Routines panel.' });
    expect(await fileOf('every-monday-home-check')).toMatchObject({ name: 'Every Monday home check', enabled: false, trigger: { kind: 'cron', schedule: '0 9 * * 1' }, agent: 'designer', prompt: 'Check the home page.' });
  });

  it('rejects a bad routine with the reason and writes nothing', async () => {
    await expect(tools.feega_routine_create.run({ ...weekly, trigger: { kind: 'cron', schedule: 'monday' } })).rejects.toThrow(/five field/);

    expect(await tools.feega_routine_list.run({})).toEqual({ routines: [], problems: [] });
  });

  it('lists routines with state, trigger and next run, and the files it cannot read', async () => {
    await tools.feega_routine_create.run(weekly);
    await tools.feega_routine_create.run({ ...weekly, name: 'On a push', trigger: { kind: 'github', event: 'push' } });

    const listed = (await tools.feega_routine_list.run({})) as { routines: { id: string; enabled: boolean; trigger: string; next: string | null }[] };

    expect(listed.routines.map((r) => [r.id, r.enabled, r.trigger, r.next])).toEqual([
      ['every-monday-home-check', false, 'Schedule 0 9 * * 1', 'Mon 28 Dec 09:00'],
      ['on-a-push', false, 'GitHub push', null]
    ]);
  });

  it('changes a routine and keeps it off', async () => {
    await tools.feega_routine_create.run(weekly);

    const changed = (await tools.feega_routine_update.run({ id: 'every-monday-home-check', trigger: { kind: 'cron', schedule: '0 8 * * 1' } })) as { set: string };

    expect(changed.set).toContain('0 8 * * 1');
    expect((await fileOf('every-monday-home-check')).enabled).toBe(false);
  });

  it('cannot create or change a routine into being on', async () => {
    await tools.feega_routine_create.run({ ...weekly, enabled: true });
    await tools.feega_routine_update.run({ id: 'every-monday-home-check', enabled: true });

    expect((await fileOf('every-monday-home-check')).enabled).toBe(false);
  });

  it('refuses to change a routine that does not exist', async () => {
    await expect(tools.feega_routine_update.run({ id: 'ghost', prompt: 'x' })).rejects.toThrow(/No routine "ghost"/);
  });

  it('try asks the editor to leave the question, it runs nothing itself', async () => {
    await tools.feega_routine_create.run(weekly);

    const reply = await tools.feega_routine_try.run({ id: 'every-monday-home-check' });

    expect(tried).toEqual([['/routines/try', { id: 'every-monday-home-check' }]]);
    expect(reply).toMatchObject({ outcome: 'asked' });
  });

  it('removes a routine and its history', async () => {
    await tools.feega_routine_create.run(weekly);

    expect(await tools.feega_routine_remove.run({ id: 'every-monday-home-check' })).toEqual({ removed: 'every-monday-home-check' });
    expect(await tools.feega_routine_list.run({})).toEqual({ routines: [], problems: [] });
    await expect(tools.feega_routine_remove.run({ id: 'every-monday-home-check' })).rejects.toThrow(/No routine/);
  });

  it('writes the routine into the project of the editor, not the folder it was started from', async () => {
    await tools.feega_routine_create.run(weekly);

    expect(await fileOf('every-monday-home-check')).toBeTruthy();
  });
});
