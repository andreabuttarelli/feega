import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import type { TeamApi, TeamDraft } from './content/team-mode';
import type { Platform } from './platform';
import { inspectSession } from './session';

const ORIGIN = 'https://client.example';
const FIELD = 'index.html:3:1';
const SETTLE_MS = 80;

const teamApi = () => {
  const drafts: TeamDraft[] = [];
  const scheduled: string[] = [];
  const api: TeamApi = {
    match: async () => ({ origin: ORIGIN, slug: 'client' }),
    drafts: async () => drafts,
    saveDraft: async (_origin, route, original, text) => void drafts.push({ route, original, text, status: 'draft' } as TeamDraft),
    publish: async () => undefined,
    schedule: async (_origin, runAt) => void scheduled.push(runAt)
  };

  return { api, drafts, scheduled };
};

async function open(api: TeamApi) {
  const dir = mkdtempSync(join(tmpdir(), 'feega-team-content-'));
  writeFileSync(join(dir, 'package.json'), '{}');
  const sent: ViewMessage[] = [];
  let hear: (message: HostMessage) => void = () => undefined;
  const git = () => async (args: string[]) => ({ code: 0, out: args[0] === 'remote' ? 'git@github.com:acme/site.git' : 'main', err: '' });
  const platform = {
    account: memoryAccountStore(),
    version: '1',
    launcher: '',
    send: (message: ViewMessage) => void sent.push(message),
    receive: (handler: (message: HostMessage) => void) => void (hear = handler),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    git,
    teams: { teamUrl: 'https://team.example', teams: async () => [], chooseTeam: async () => undefined, siteEdit: api }
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

  const say = async (message: HostMessage) => {
    hear(message);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  };
  const answers = () => sent.filter((one): one is Extract<ViewMessage, { kind: ToView.ContentSaved }> => one.kind === ToView.ContentSaved);

  return { say, answers, stop: () => session.stop() };
}

describe('a team editor on a registered site', () => {
  it('saves a draft in the team store and hears it was saved', async () => {
    const team = teamApi();
    const session = await open(team.api);

    await session.say({ kind: ToHost.ContentDraft, at: FIELD, was: 'Hello', value: 'Hello there' });

    expect(team.drafts.map((draft) => draft.text)).toEqual(['Hello there']);
    expect(session.answers().at(-1)).toMatchObject({ id: FIELD, ok: true });
    await session.stop();
  });

  it('schedules the saved drafts and hears it was scheduled', async () => {
    const team = teamApi();
    const session = await open(team.api);
    await session.say({ kind: ToHost.ContentDraft, at: FIELD, was: 'Hello', value: 'Hello there' });

    await session.say({ kind: ToHost.ContentSchedule, runAt: '2026-12-25T09:00:00.000Z' });

    expect(team.scheduled).toEqual(['2026-12-25T09:00:00.000Z']);
    expect(session.answers().at(-1)).toMatchObject({ ok: true, note: 'Scheduled' });
    await session.stop();
  });

  it('hears why scheduling failed when the team refuses it', async () => {
    const team = teamApi();
    team.api.schedule = async () => {
      throw new Error('Plan does not include scheduling');
    };
    const session = await open(team.api);
    await session.say({ kind: ToHost.ContentDraft, at: FIELD, was: 'Hello', value: 'Hello there' });

    await session.say({ kind: ToHost.ContentSchedule, runAt: '2026-12-25T09:00:00.000Z' });

    expect(session.answers().at(-1)).toMatchObject({ ok: false, reason: 'Plan does not include scheduling' });
    await session.stop();
  });
});
