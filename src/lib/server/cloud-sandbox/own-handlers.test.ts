import { memoryCopies } from './copy';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const CREATED_LONG_AGO = '2026-01-01T00:00:00Z';

const mocks = vi.hoisted(() => ({ db: null as unknown, deps: null as unknown, user: null as unknown, env: {} as Record<string, string> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: mocks.user, orgId: 'org-1' } })
}));

vi.mock('$lib/server/cloud/plan', async (importActual) => ({
  ...(await importActual<typeof import('$lib/server/cloud/plan')>()),
  planOf: async () => ({ state: 'team_paid', editors: 1, seats: 0 })
}));

vi.mock('$lib/server/ai-credits/trial-state', async (importActual) => ({
  ...(await importActual<typeof import('$lib/server/ai-credits/trial-state')>()),
  trialModeFor: async () => 'off'
}));

vi.mock('$lib/server/cloud/bought-tier', () => ({ boughtTierOf: async () => null }));

vi.mock('./deps', () => ({ sandboxDeps: () => mocks.deps }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { appsHandler, openHandler, statusHandler } from './handlers';
import { sandboxStore } from './ledger-db';
import { EMPTY_TREE, ownRepoOf } from './own-files';
import { nameOf, type Deps } from './service';
import { fakeProvider } from './testing/fake-provider';

const NOW = Date.UTC(2026, 11, 31, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const REPO_PROJECT = '44444444-4444-4444-4444-444444444444';
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };

const noHub = { userId: 'ada', hub: null } as never;
const withHub = { userId: 'ada', hub: { token: async () => 'ghs_1', headOf: async () => 'abc123def456' } } as never;

function world() {
  const provider = fakeProvider(NOW);
  const supabase = fakeDb(
    {
      team_projects: [
        { id: PROJECT, org_id: ORG, name: 'sketch', repo: null },
        { id: REPO_PROJECT, org_id: ORG, name: 'shop', repo: 'acme/shop' }
      ],
      orgs_members: [{ org_id: ORG, user_id: 'ada', role: 'developer' }]
    },
    { unique: { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] } }
  );
  const store = sandboxStore(supabase);
  const deps: Deps = {
    provider,
    store,
    copies: memoryCopies(),
    env: READY_ENV,
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: {
      hosting: async () => null,
      visitors: async () => 0,
      session: async () => null,
      start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 3_600_000, ended: false }),
      touch: async () => undefined,
      close: async () => undefined,
      hostToken: async () => 'host'
    }
  };
  mocks.db = supabase;
  mocks.deps = deps;

  return { provider, store, deps };
}

beforeEach(() => {
  mocks.user = { id: 'ada', email_confirmed_at: CREATED_LONG_AGO, created_at: CREATED_LONG_AGO };
  delete mocks.env.CLOUD_OWN_PROJECTS;
});

describe('openHandler with own projects', () => {
  it('opens a project with repo null without GitHub when CLOUD_OWN_PROJECTS is 1', async () => {
    mocks.env.CLOUD_OWN_PROJECTS = '1';
    const { provider, store } = world();

    const response = await openHandler(noHub, { project: PROJECT });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: 'started', sid: 'sid1', state: 'installing' });
    const row = await store.byProject(PROJECT);
    expect(row?.repo).toBe(ownRepoOf(PROJECT));
    expect(row?.baseSha).toBe(EMPTY_TREE);
    expect(JSON.stringify(provider.calls.find((call) => call.op === 'run')?.args)).toContain('git init -q');
    expect(JSON.stringify(provider.calls.find((call) => call.op === 'run')?.args)).not.toContain('git remote add origin');
  });

  it('refuses a project with repo null when the switch is off, matching today', async () => {
    world();

    expect((await openHandler(withHub, { project: PROJECT })).status).toBe(400);
    expect(await (await openHandler(withHub, { project: PROJECT })).json()).toEqual({ error: 'project_has_no_repo' });
    expect((await openHandler(noHub, { project: PROJECT })).status).toBe(401);
  });

  it('keeps repository projects unchanged when the switch is on', async () => {
    mocks.env.CLOUD_OWN_PROJECTS = '1';
    const { provider } = world();

    expect((await openHandler(noHub, { project: REPO_PROJECT })).status).toBe(401);
    expect((await openHandler(withHub, { project: REPO_PROJECT })).status).toBe(200);
    expect(JSON.stringify(provider.calls.find((call) => call.op === 'run')?.args)).toContain('tarball/abc123def456');
  });

  it('returns an empty app list for a project with no repository', async () => {
    mocks.env.CLOUD_OWN_PROJECTS = '1';
    world();

    expect(await (await appsHandler(withHub, { project: PROJECT })).json()).toEqual({ apps: [] });
  });

  it('shows no GitHub links in status for an opened own project', async () => {
    mocks.env.CLOUD_OWN_PROJECTS = '1';
    const { provider } = world();
    await openHandler(noHub, { project: PROJECT });
    provider.setStage(nameOf(ORG, PROJECT), 'ready');

    expect(await (await statusHandler(noHub, { project: PROJECT })).json()).toMatchObject({ state: 'running', saved: null });
  });
});
