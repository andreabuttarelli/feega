import { expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { ProviderKind } from './provider';
import { openSandbox, type Deps } from './service';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };

it('never offers the closed address of the last time while a project opens again', async () => {
  const store = sandboxStore(fakeDb({}, { unique: { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] } }));
  const seenAtStart: (string | null | undefined)[] = [];
  let count = 0;
  const deps: Deps = {
    provider: fakeProvider(NOW),
    kind: ProviderKind.Vercel,
    store,
    env: READY_ENV,
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    credential: async (row) => ({ token: `fmc_${row.id}_secret`, expiresAtMs: NOW + 1_200_000 }),
    shares: {
      hosting: async () => null,
      visitors: async () => 0,
      session: async () => null,
      start: async () => {
        seenAtStart.push((await store.byProject(PROJECT))?.shareSessionId);
        count += 1;

        return { sid: `sid${count}`, url: `https://sid${count}.feega.link`, expiresAtMs: NOW + 1_000_000, ended: false };
      },
      touch: async () => undefined,
      close: async () => undefined,
      hostToken: async () => 'token'
    }
  } as Deps;
  const input = { userId: 'ada-person', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: 'ghs_secret_1', account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE };

  await openSandbox(deps, input);
  const first = (await store.byProject(PROJECT))!;
  await store.patch(first.id, [first.state], { shareSessionId: 'sid1' });
  await store.move(first.id, [first.state], SandboxState.Stopped, { stoppedAtMs: NOW });
  await openSandbox(deps, input);

  expect(seenAtStart).toEqual([null, null]);
  expect((await store.byProject(PROJECT))?.shareSessionId).toBe('sid2');
});
