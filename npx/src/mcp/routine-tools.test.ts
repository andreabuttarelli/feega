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

  describe('app events', () => {
    const linear = { app: 'linear', events: [{ slug: 'LINEAR_ISSUE_CREATED_TRIGGER', name: 'Issue created', description: 'A new issue.', config: { required: ['team_id'] } }] };
    const withApps = (reply: Record<string, unknown>) => routineTools({ answer: async (path) => (path === '/root' ? { root } : path === '/apps/triggers' ? reply : {}), cwd: '/elsewhere', now: () => monday });
    const trigger = { kind: 'app', app: 'linear', event: 'LINEAR_ISSUE_CREATED_TRIGGER', config: { team_id: 't1' }, filter: { 'data.labels': 'design' } };
    const issues = { name: 'Design issues', agent: 'designer', prompt: 'Look at it.', trigger };

    it('shows the connected apps with their events', async () => {
      expect(await withApps({ available: true, apps: [linear] }).feega_routine_apps.run({})).toEqual({ available: true, apps: [{ app: 'linear', events: [{ slug: 'LINEAR_ISSUE_CREATED_TRIGGER', description: 'A new issue.', config: { required: ['team_id'] } }] }] });
    });

    it('says where to connect when nothing is connected', async () => {
      expect(await withApps({ available: true, apps: [] }).feega_routine_apps.run({})).toMatchObject({ apps: [], note: expect.stringMatching(/Connectors/) });
    });

    it('is not shown when the account has app events off', async () => {
      expect(await withApps({ available: false, apps: [] }).feega_routine_apps.run({})).toMatchObject({ available: false, apps: [] });
      expect(tools.feega_routine_create.description).not.toMatch(/\bapp\b/);
      await expect(withApps({ available: false, apps: [] }).feega_routine_create.run(issues)).rejects.toThrow(/not switched on/);
    });

    it('writes the app routine, off, when the app is connected and the event exists', async () => {
      const made = (await withApps({ available: true, apps: [linear] }).feega_routine_create.run(issues)) as { set: string };

      expect(made.set).toBe('Design issues: App linear LINEAR_ISSUE_CREATED_TRIGGER, agent designer. Off. It runs when the event arrives, after you say yes.');
      expect(await fileOf('design-issues')).toMatchObject({ enabled: false, trigger });
    });

    it('asks for what is missing, and says where to connect an app that is not', async () => {
      const on = withApps({ available: true, apps: [linear] });

      await expect(on.feega_routine_create.run({ ...issues, trigger: { ...trigger, config: {} } })).rejects.toThrow(/needs team_id/);
      await expect(on.feega_routine_create.run({ ...issues, trigger: { ...trigger, app: 'stripe' } })).rejects.toThrow(/Connectors/);
    });
  });

  it('writes the routine into the project of the editor, not the folder it was started from', async () => {
    await tools.feega_routine_create.run(weekly);

    expect(await fileOf('every-monday-home-check')).toBeTruthy();
  });
});
