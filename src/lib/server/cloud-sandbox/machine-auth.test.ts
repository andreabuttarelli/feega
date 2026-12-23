import { describe, expect, it } from 'vitest';
import { mintCredential } from './machine-credential';
import { Caller, machineCallerOf, type MachineAuth } from './machine-auth';

const SECRET = 'relay-signing-secret';
const NOW = 1_800_000_000_000;
const claims = { sbx: 'sbx-1', org: 'org-1', sub: 'user-1' };

const request = (token?: string) => new Request('https://oh.test/api/v1/ai/v1/messages', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {} });

const auth = (over: Partial<MachineAuth> = {}): MachineAuth => ({ secret: SECRET, nowMs: () => NOW, live: async (id) => (id === 'sbx-1' ? { orgId: 'org-1' } : null), ...over });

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
});
