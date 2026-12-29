import { describe, expect, it } from 'vitest';
import { OrgAction, OrgRoleName } from '$lib/org-roles';
import { appsAccessOf } from '$lib/server/composio/apps-access';
import { mintCredential } from '$lib/server/cloud-sandbox/machine-credential';
import { memoryStore } from './memory-store';
import { readForRun, readerOf, type ReaderPorts } from './reading';
import { RULES } from './rules';
import { RunKind, RunState, type Project } from './store';

const SECRET = 'relay-secret';
const NOON = Date.parse('2026-12-29T11:00:00Z');
const SANDBOXES: Record<string, string> = { s1: 'p1', s2: 'p2', s3: 'p1' };

async function world() {
  const store = memoryStore();
  await store.save({ projectId: 'p1', orgId: 'org', followed: ['zorblax'] } as Project);
  await store.save({ projectId: 'p2', orgId: 'org', followed: ['zorblax'] } as Project);
  const run = (await store.addRun({ projectId: 'p1', orgId: 'org', key: 'k', kind: RunKind.Work, state: RunState.Running, agent: 'a', wokeBy: 'x', routineId: null, content: '', line: '', createdAt: NOON }))!;
  const auth = { secret: SECRET, nowMs: () => NOON, live: async (sandboxId: string) => ({ orgId: sandboxId === 's3' ? 'other' : 'org' }) };
  const home = async (sandboxId: string) => ({ orgId: 'org', projectId: SANDBOXES[sandboxId] });
  const ports: ReaderPorts = {
    auth,
    on: true,
    store,
    home,
    access: (request) => appsAccessOf(request, new URL(request.url), OrgAction.ManageApps, { auth, home, member: async () => ({ role: OrgRoleName.Owner, orgName: 'Acme', userName: 'ada' }), person: async () => new Response(null, { status: 401 }) })
  };
  const asking = async (sbx: string, org = 'org') => new Request('https://oh.test', { headers: { authorization: `Bearer ${await mintCredential({ sbx, org, sub: 'ada' }, SECRET, NOON)}` } });

  return { store, run, ports, asking };
}

describe('a machine reading a connected app', () => {
  it('may, only while a run of its project is open', async () => {
    const w = await world();

    expect(await readerOf(await w.asking('s1'), w.ports)).toEqual({ orgId: 'org', runId: w.run.id, apps: ['zorblax'] });
    await w.store.move(w.run.id, RunState.Running, { state: RunState.Done });
    expect(await readerOf(await w.asking('s1'), w.ports)).toBeNull();
  });

  it.each([['another project of the team', 's2', 'org'], ['a project of another team', 's3', 'other']])('is refused to the machine of %s', async (_whose, sbx, org) => {
    const w = await world();

    expect(await readerOf(await w.asking(sbx, org), w.ports)).toBeNull();
  });

  const reader = { orgId: 'org', runId: 'run1', apps: ['zorblax'] };

  it.each([
    ['an answer', { ok: 1 }, 'answered'],
    ['one too large to take in', 'x'.repeat(RULES.readAnswerChars), 'too_large']
  ])('leaves a line in the run log for %s', async (_what, answer, outcome) => {
    const w = await world();
    const reading = readForRun({ read: async () => answer, log: w.store.logRead, now: () => NOON }, reader, 'ZORBLAX_LIST', {});

    await (outcome === 'answered' ? expect(reading).resolves.toEqual(answer) : expect(reading).rejects.toThrow('too large'));

    expect((await w.store.reads('run1')).map((one) => [one.tool, one.outcome])).toEqual([['ZORBLAX_LIST', outcome]]);
  });

  it('logs a refused call too', async () => {
    const w = await world();
    const read = async () => Promise.reject(new Error('This tool is not marked as only reading.'));

    await expect(readForRun({ read, log: w.store.logRead, now: () => NOON }, reader, 'ZORBLAX_SEND', {})).rejects.toThrow('only reading');

    expect((await w.store.reads('run1'))[0].outcome).toBe('refused');
  });
});
