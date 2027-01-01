import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { mintCredential } from './machine-credential';
import { Caller, machineCallerOf, type MachineAuth } from './machine-auth';
import { liveFrom } from './machine-auth-db';
import { SandboxState } from './states';

const SECRET = 'relay-signing-secret';
const NOW = 1_800_000_000_000;
const claims = { sbx: 'sbx-1', org: 'org-1', sub: 'user-1' };

const request = (token?: string) => new Request('https://oh.test/api/v1/ai/v1/messages', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {} });

const auth = (over: Partial<MachineAuth> = {}): MachineAuth => ({
  secret: SECRET,
  nowMs: () => NOW,
  live: async (id, projectId) => (id === 'sbx-1' ? { orgId: 'org-1', ...(projectId ? { projectId } : {}) } : null),
  ...over
});

describe('machineCallerOf', () => {
  it('leaves a session token or a key to the usual auth', async () => {
    expect(await machineCallerOf(request('feega_live_abc'), auth())).toEqual({ kind: Caller.NotMachine });
    expect(await machineCallerOf(request(), auth())).toEqual({ kind: Caller.NotMachine });
  });

  it('knows the team and the opener of a live machine', async () => {
    const token = await mintCredential(claims, SECRET, NOW);

    expect(await machineCallerOf(request(token), auth())).toEqual({ kind: Caller.Machine, orgId: 'org-1', userId: 'user-1', sandboxId: 'sbx-1' });
  });

  it('refuses once the machine is no longer live', async () => {
    const token = await mintCredential(claims, SECRET, NOW);

    expect(await machineCallerOf(request(token), auth({ live: async () => null }))).toEqual({ kind: Caller.Refused });
  });

  it('refuses a machine of another team than the credential names', async () => {
    const token = await mintCredential(claims, SECRET, NOW);

    expect(await machineCallerOf(request(token), auth({ live: async () => ({ orgId: 'org-2' }) }))).toEqual({ kind: Caller.Refused });
  });

  it('refuses an expired or forged credential and any credential when no secret is set', async () => {
    const token = await mintCredential(claims, SECRET, NOW);

    expect(await machineCallerOf(request(token), auth({ nowMs: () => NOW + 3_600_000 }))).toEqual({ kind: Caller.Refused });
    expect(await machineCallerOf(request(`${token}x`), auth())).toEqual({ kind: Caller.Refused });
    expect(await machineCallerOf(request(token), auth({ secret: undefined }))).toEqual({ kind: Caller.Refused });
  });

  it('passes a project claim to live and returns that project when hosted', async () => {
    const token = await mintCredential({ ...claims, prj: 'proj-a' }, SECRET, NOW);

    expect(await machineCallerOf(request(token), auth())).toEqual({ kind: Caller.Machine, orgId: 'org-1', userId: 'user-1', sandboxId: 'sbx-1', projectId: 'proj-a' });
  });

  it('refuses a project claim when live returns null, omits projectId, or returns another project', async () => {
    const token = await mintCredential({ ...claims, prj: 'proj-a' }, SECRET, NOW);

    expect(await machineCallerOf(request(token), auth({ live: async () => null }))).toEqual({ kind: Caller.Refused });
    expect(await machineCallerOf(request(token), auth({ live: async () => ({ orgId: 'org-1' }) }))).toEqual({ kind: Caller.Refused });
    expect(await machineCallerOf(request(token), auth({ live: async () => ({ orgId: 'org-1', projectId: 'own-proj' }) }))).toEqual({ kind: Caller.Refused });
  });
});

describe('liveFrom', () => {
  const row = (id: string, orgId: string, projectId: string, state: SandboxState) => ({
    id,
    org_id: orgId,
    project_id: projectId,
    provider: 'vercel',
    provider_name: `fs-${id}`,
    region: 'fra1',
    repo: 'acme/app',
    state,
    created_by: 'user-1',
    created_at: new Date(NOW).toISOString()
  });

  const hosted = (sandboxId: string, projectId: string, orgId: string, port: number, state: SandboxState) => ({
    id: `mp-${sandboxId}-${projectId}`,
    sandbox_id: sandboxId,
    project_id: projectId,
    org_id: orgId,
    port,
    state,
    created_by: 'user-1',
    created_at: new Date(NOW).toISOString()
  });

  it('returns the hosted project on the same machine, and refuses other machines, deleted projects, and other orgs', async () => {
    const db = fakeDb({
      cloud_sandboxes: [row('sbx-1', 'org-1', 'own-1', SandboxState.Running), row('sbx-2', 'org-1', 'own-2', SandboxState.Running)],
      cloud_machine_projects: [
        hosted('sbx-1', 'proj-a', 'org-1', 4702, SandboxState.Running),
        hosted('sbx-1', 'proj-del', 'org-1', 4703, SandboxState.Deleted),
        hosted('sbx-1', 'proj-stopped', 'org-1', 4705, SandboxState.Stopped),
        hosted('sbx-1', 'proj-failed', 'org-1', 4706, SandboxState.Failed),
        hosted('sbx-1', 'proj-org', 'org-2', 4704, SandboxState.Running),
        hosted('sbx-2', 'proj-b', 'org-1', 4702, SandboxState.Running)
      ]
    });

    expect(await liveFrom(db, 'sbx-1', 'proj-a')).toEqual({ orgId: 'org-1', projectId: 'proj-a' });
    expect(await liveFrom(db, 'sbx-1', 'proj-b')).toBeNull();
    expect(await liveFrom(db, 'sbx-1', 'proj-del')).toBeNull();
    expect(await liveFrom(db, 'sbx-1', 'proj-stopped')).toBeNull();
    expect(await liveFrom(db, 'sbx-1', 'proj-failed')).toBeNull();
    expect(await liveFrom(db, 'sbx-1', 'proj-org')).toBeNull();
    expect(await liveFrom(db, 'sbx-1')).toMatchObject({ orgId: 'org-1', projectId: 'own-1' });
  });
});
