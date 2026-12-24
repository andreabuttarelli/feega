import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { memorySaved } from '$lib/server/cloud-sandbox/autosave';
import { sandboxStore } from '$lib/server/cloud-sandbox/ledger-db';
import type { MachineAuth } from '$lib/server/cloud-sandbox/machine-auth';
import { mintCredential } from '$lib/server/cloud-sandbox/machine-credential';
import { openSandbox, type Deps } from '$lib/server/cloud-sandbox/service';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import { Visibility } from '$lib/server/cloud-sandbox/visibility';
import { fakeBox } from '$lib/server/cloud-sandbox/testing/fake-box';
import { fakeGithub } from '$lib/server/cloud-sandbox/testing/fake-github-write';
import { fakeProvider } from '$lib/server/cloud-sandbox/testing/fake-provider';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from '$lib/server/cloud-sandbox/testing/trusted';
import { CloudAct } from '../../../../inspect/src/cloud-work';
import { workHandler } from './work';

const NOW = Date.UTC(2026, 11, 24, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const SECRET = 'relay-secret';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };

async function running() {
  const provider = fakeProvider(NOW);
  const store = sandboxStore(fakeDb({}, { unique: UNIQUE }));
  const gh = fakeGithub();
  const box = fakeBox({ 'a.txt': 'one' });
  const deps: Deps = {
    provider,
    store,
    env: { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' },
    nowMs: () => NOW,
    host: { spec: 'feega@0.9.1' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: { hosting: async () => null, visitors: async () => 0, session: async () => null, start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 3_600_000, ended: false }), touch: async () => undefined, close: async () => undefined, hostToken: async () => 'host' }
  };
  await openSandbox(deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: null, account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });
  const row = (await store.byProject(PROJECT))!;
  await store.move(row.id, [row.state], SandboxState.Running, { baseSha: 'abc123' });
  deps.saved = memorySaved();
  deps.github = async () => ({ ...gh, baseEntries: async () => [{ path: 'a.txt', mode: '100644', sha: createHash('sha1').update('one').digest('hex') }] });
  provider.run = async (_name, command) => ({ exitCode: 0, stderr: '', stdout: await box.run(command.args!.join(' ')) });
  box.edit('a.txt', 'two');

  const auth: MachineAuth = { secret: SECRET, nowMs: () => NOW, live: async (id) => (await store.live()).find((entry) => entry.id === id) ?? null };
  const ask = async (act: string, { org = ORG, secret = SECRET } = {}) =>
    workHandler(new Request('https://oh.feega.app/api/v1/me/work', { method: 'POST', headers: { authorization: `Bearer ${await mintCredential({ sbx: row.id, org, sub: 'ada' }, secret, NOW)}` }, body: JSON.stringify({ act }) }), { auth, deps });

  return { ask, gh, deps, auth };
}

const branchesOf = (gh: ReturnType<typeof fakeGithub>) => [...gh.refs.keys()].filter((ref) => ref.startsWith('feega/'));

describe('the machine asking Feega about its own work', () => {
  it('saves on the click of a person and answers with the server truth', async () => {
    const { ask, gh } = await running();
    const body = await (await ask(CloudAct.Save)).json();

    expect(body).toMatchObject({ project: PROJECT, done: { ok: true, branch: expect.stringMatching(/^feega\/shop-/) } });
    expect(branchesOf(gh)).toHaveLength(1);
  });

  it('opens a pull request when asked', async () => {
    const { ask } = await running();

    expect((await (await ask(CloudAct.Pull)).json()).done.pullUrl).toContain('/pull/');
  });

  it.each([CloudAct.Retry, CloudAct.Status])('never makes a visible branch of a public repo for %s', async (act) => {
    const { ask, gh, deps } = await running();
    const write = (await deps.github!(ORG))!;
    deps.github = async () => ({ ...write, visibility: async () => Visibility.Public });
    await ask(act);

    expect(branchesOf(gh)).toEqual([]);
  });

  it('shows the not saved bar after GitHub refused', async () => {
    const { ask, deps } = await running();
    deps.github = async () => null;
    await ask(CloudAct.Retry);
    const body = await (await ask(CloudAct.Status)).json();

    expect(body.bar).toMatchObject({ kind: 'bar', button: { action: 'connect' } });
  });

  it('is refused with another secret, another team, no credential or an unknown act', async () => {
    const { ask, auth, deps } = await running();

    expect((await ask(CloudAct.Save, { secret: 'other' })).status).toBe(401);
    expect((await ask(CloudAct.Save, { org: 'another-team' })).status).toBe(401);
    expect((await workHandler(new Request('https://oh.feega.app/api/v1/me/work', { method: 'POST', body: '{"act":"save"}' }), { auth, deps })).status).toBe(401);
    expect((await ask('delete-everything')).status).toBe(400);
  });
});
