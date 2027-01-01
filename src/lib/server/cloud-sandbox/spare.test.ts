import { describe, expect, it } from 'vitest';
import { MachineSize } from '$lib/machine-rates';
import { Agent37Region, agent37Provider, type Http } from './agent37-provider';
import { FilesWait, bootstrapScript, hostInstall, hostScript } from './bootstrap';
import { leftoverOf } from './leftovers';
import { NotReady } from './ledger-db';
import { DAY_WINDOW_MS, HOUR_MS, SANDBOX_TIMEOUT_MS } from './limits';
import { networkPolicyOf } from './policy';
import { NoRoom, ProviderKind, RunState, type CreateSpec } from './provider';
import { SPARE_PREFIX, SPARE_TAG, keepSpares, machineFor, type SpareDeps } from './spare';
import { sparesDb, type NewSpare, type SpareRow, type Spares } from './spares-db';
import { fakeAgent37 } from './testing/fake-agent37';
import { fakeProvider } from './testing/fake-provider';

const KEY = 'sk_live_test';
const TEMPLATE = 'agent37-base';
const REGION = Agent37Region.Eu;
const PROJECT_TAGS = { app: 'feega-sandbox', org: 'org-1', project: 'proj-1' };

const projectSpec = (name = 'fs-proj'): CreateSpec => ({
  name,
  tags: PROJECT_TAGS,
  timeoutMs: SANDBOX_TIMEOUT_MS,
  networkPolicy: networkPolicyOf({ github: null })
});

function memorySpares(initial: SpareRow[] = []): Spares {
  const rows = new Map<string, SpareRow>(initial.map((row) => [row.name, { ...row }]));

  return {
    list: async () => [...rows.values()].sort((a, b) => a.createdAtMs - b.createdAtMs),
    async add(row: NewSpare) {
      rows.set(row.name, { name: row.name, template: row.template, region: row.region, createdAtMs: row.createdAtMs ?? 0 });
    },
    async claim(template, region) {
      for (const row of [...rows.values()].sort((a, b) => a.createdAtMs - b.createdAtMs)) {
        if (row.template !== template || row.region !== region) {
          continue;
        }
        if (rows.delete(row.name)) {
          return row;
        }
      }

      return null;
    },
    drop: async (name) => rows.delete(name)
  };
}

function fakeAtomicClient(initial: SpareRow[]) {
  const rows = new Map<string, SpareRow>(initial.map((row) => [row.name, { ...row }]));

  const queryFor = () => {
    let op: 'select' | 'insert' | 'delete' = 'select';
    const filters: Record<string, string> = {};
    let payload: Record<string, unknown> | null = null;

    const execute = async () => {
      await Promise.resolve();
      if (op === 'select') {
        const list = [...rows.values()]
          .sort((a, b) => a.createdAtMs - b.createdAtMs)
          .map((row) => ({ name: row.name, template: row.template, region: row.region, created_at: new Date(row.createdAtMs).toISOString() }));

        return { data: list, error: null };
      }
      if (op === 'insert' && payload) {
        const name = payload.name as string;
        rows.set(name, { name, template: payload.template as string, region: payload.region as string, createdAtMs: Date.now() });

        return { data: null, error: null };
      }
      const target = filters.name ? rows.get(filters.name) : undefined;
      const matched = target && (!filters.template || target.template === filters.template) && (!filters.region || target.region === filters.region);
      if (!matched || !target) {
        return { data: null, error: null };
      }
      rows.delete(target.name);

      return { data: { name: target.name, template: target.template, region: target.region, created_at: new Date(target.createdAtMs).toISOString() }, error: null };
    };

    const builder = {
      select: () => builder,
      order: () => execute(),
      insert: (body: Record<string, unknown>) => {
        op = 'insert';
        payload = body;

        return execute();
      },
      delete: () => {
        op = 'delete';

        return builder;
      },
      eq: (column: string, value: string) => {
        filters[column] = value;

        return builder;
      },
      maybeSingle: () => execute()
    };

    return builder;
  };

  return { from: () => queryFor() } as never;
}

describe('spare machines', () => {
  it('gives one machine to one caller when two claims race', async () => {
    const spares = sparesDb(fakeAtomicClient([{ name: 'spare-aaa', template: TEMPLATE, region: REGION, createdAtMs: 1_000 }]));

    const [first, second] = await Promise.all([spares.claim(TEMPLATE, REGION), spares.claim(TEMPLATE, REGION)]);
    const winners = [first, second].filter((row): row is SpareRow => row !== null);

    expect(winners).toHaveLength(1);
    expect(winners[0].name).toBe('spare-aaa');
  });

  it('leaves the spare asleep when the plan has a larger machine', async () => {
    const provider = fakeProvider();
    const spares = memorySpares([{ name: `${SPARE_PREFIX}a`, template: TEMPLATE, region: REGION, createdAtMs: 0 }]);

    await machineFor({ provider, kind: ProviderKind.Agent37, spares, env: {}, nowMs: () => 0 }, { ...projectSpec(), size: MachineSize.FourCpuEightGb });

    expect(provider.calls.map((call) => call.op)).toEqual(['create']);
    expect(await spares.list()).toHaveLength(1);
  });

  it.each([
    [409, 'instance_limit_reached'],
    [409, 'capacity_unavailable'],
    [400, 'invalid_request']
  ])('starts the smallest machine and says its real size when a larger one is refused with %i %s', async (status, code) => {
    const fake = fakeAgent37();
    const provider = agent37Provider({ http: fake.http, key: KEY, region: REGION, nowMs: () => fake.clock.nowMs });
    fake.failNext = { status, code };

    const view = await machineFor({ provider, kind: ProviderKind.Agent37, env: {}, nowMs: () => 0 }, { ...projectSpec(), size: MachineSize.FourCpuSixteenGb });

    expect(view.size).toBe(MachineSize.TwoCpuFourGb);
    expect([...fake.boxes.values()].map((box) => box.resources)).toEqual([{ cpu: 2, memory: 4, disk: 10 }]);
    const keys = fake.seen.filter((call) => call.method === 'POST').map((call) => call.headers['Idempotency-Key']);
    expect(new Set(keys).size).toBe(2);
  });

  it('starts no second machine when it is unknown if the larger one was made', async () => {
    const fake = fakeAgent37();
    const provider = agent37Provider({ http: fake.http, key: KEY, region: REGION, nowMs: () => fake.clock.nowMs });
    fake.failNext = { status: 500, code: 'internal' };

    await expect(machineFor({ provider, kind: ProviderKind.Agent37, env: {}, nowMs: () => 0 }, { ...projectSpec(), size: MachineSize.FourCpuSixteenGb })).rejects.toThrow('internal');

    expect(fake.boxes.size).toBe(0);
  });

  it('falls back to a normal create and removes the spare when adopt fails', async () => {
    const provider = fakeProvider();
    const spares = memorySpares();
    const deps: SpareDeps = { provider, kind: ProviderKind.Agent37, spares, env: { SANDBOX_SPARES: '1' }, nowMs: () => provider.clock.nowMs };

    await keepSpares(deps);
    const [spare] = await spares.list();
    provider.failAdopt();

    const view = await machineFor(deps, projectSpec('fs-fallback'));

    expect(view.name).toBe('fs-fallback');
    expect(view.state).toBe(RunState.Running);
    expect(provider.boxes.has(spare.name)).toBe(false);
    expect(provider.boxes.has('fs-fallback')).toBe(true);
    expect(provider.calls.some((call) => call.op === 'removeSpare' && call.name === spare.name)).toBe(true);
    expect(provider.calls.some((call) => call.op === 'create' && call.name === 'fs-fallback')).toBe(true);
  });

  it('creates nothing while the table that remembers spares is missing', async () => {
    const provider = fakeProvider();
    const spares: Spares = { ...memorySpares(), list: async () => Promise.reject(new NotReady()) };

    await keepSpares({ provider, kind: ProviderKind.Agent37, spares, env: { SANDBOX_SPARES: '1' }, nowMs: () => provider.clock.nowMs });

    expect(provider.boxes.size).toBe(0);
  });

  it('propagates NoRoom from the fallback create after adopt fails', async () => {
    const provider = fakeProvider();
    const spares = memorySpares([{ name: 'spare-one', template: TEMPLATE, region: REGION, createdAtMs: provider.clock.nowMs }]);
    provider.boxes.set('spare-one', { state: RunState.Stopped, deadlineMs: null, tags: { app: SPARE_TAG }, policy: 'deny-all', sessionSeq: 1, files: new Map(), stage: null, app: null, changes: 0, createdAtMs: provider.clock.nowMs, asleep: true });
    provider.failAdopt();
    provider.create = async () => {
      throw new NoRoom();
    };
    const deps: SpareDeps = { provider, kind: ProviderKind.Agent37, spares, env: { SANDBOX_SPARES: '1' }, nowMs: () => provider.clock.nowMs };

    await expect(machineFor(deps, projectSpec('fs-noroom'))).rejects.toBeInstanceOf(NoRoom);
  });

  it('does not delete a machine renamed to a project between listing and removal', async () => {
    const fake = fakeAgent37();
    let renamed = false;
    const racingHttp: Http = async (url, init) => {
      if (!renamed && init.method === 'GET' && url.includes('/instances/ab12cd34')) {
        renamed = true;
        const box = [...fake.boxes.values()][0];
        box.name = 'fs-real-project';
        box.metadata = { ...PROJECT_TAGS };
      }

      return fake.http(url, init);
    };
    const provider = agent37Provider({ http: racingHttp, key: KEY, region: REGION, nowMs: () => fake.clock.nowMs });
    await provider.create({ name: `${SPARE_PREFIX}1234567890abcdef12345678`, tags: { app: SPARE_TAG }, timeoutMs: SANDBOX_TIMEOUT_MS, networkPolicy: 'deny-all' });

    await provider.removeSpare!(`${SPARE_PREFIX}1234567890abcdef12345678`);

    expect(fake.boxes.size).toBe(1);
    expect([...fake.boxes.values()][0].name).toBe('fs-real-project');
    expect(fake.seen.some((call) => call.method === 'DELETE')).toBe(false);
  });

  it('creates nothing when SANDBOX_SPARES is unset', async () => {
    const provider = fakeProvider();
    const spares = memorySpares();
    const deps: SpareDeps = { provider, kind: ProviderKind.Agent37, spares, env: {}, nowMs: () => provider.clock.nowMs };

    const tally = await keepSpares(deps);

    expect(tally).toEqual({ created: 0, dropped: 0, removed: 0 });
    expect(provider.boxes.size).toBe(0);
    expect(await spares.list()).toHaveLength(0);
  });

  it('removes spares when SANDBOX_SPARES is turned off', async () => {
    const provider = fakeProvider();
    const spares = memorySpares();
    await keepSpares({ provider, kind: ProviderKind.Agent37, spares, env: { SANDBOX_SPARES: '1' }, nowMs: () => provider.clock.nowMs });
    expect(provider.boxes.size).toBe(1);

    const tally = await keepSpares({ provider, kind: ProviderKind.Agent37, spares, env: { SANDBOX_SPARES: '0' }, nowMs: () => provider.clock.nowMs });

    expect(tally).toEqual({ created: 0, dropped: 1, removed: 1 });
    expect(provider.boxes.size).toBe(0);
    expect(await spares.list()).toHaveLength(0);
  });

  it('clips billed session time to feega_claimed_ms after adopting a spare', async () => {
    const fake = fakeAgent37();
    const provider = agent37Provider({ http: fake.http, key: KEY, region: REGION, nowMs: () => fake.clock.nowMs });
    const spareName = `${SPARE_PREFIX}abcdef1234567890abcdef12`;

    await provider.create({ name: spareName, tags: { app: SPARE_TAG }, timeoutMs: SANDBOX_TIMEOUT_MS, networkPolicy: 'deny-all' });
    fake.clock.nowMs += 10_000;
    await provider.sleep(spareName);
    fake.clock.nowMs += HOUR_MS;

    const claimedAtMs = fake.clock.nowMs;
    const view = await provider.adopt!(spareName, projectSpec('fs-adopted'));
    expect(view.name).toBe('fs-adopted');
    expect(view.state).toBe(RunState.Running);

    fake.clock.nowMs += 600_000;
    await provider.stop('fs-adopted');

    const [session] = await provider.sessions('fs-adopted');
    expect(session.startedAtMs).toBeGreaterThanOrEqual(claimedAtMs);
    expect(session.durationMs).toBe(600_000);
  });

  it('keeps spare machines untouched by leftover rules', () => {
    const nowMs = 10 * DAY_WINDOW_MS;
    const spare = { name: `${SPARE_PREFIX}000000000000000000000000`, tags: { app: SPARE_TAG }, createdAtMs: nowMs - 2 * DAY_WINDOW_MS };

    expect(leftoverOf(spare, { nowMs })).toBeNull();
  });

  it('starts a waiting editor with no secrets, probes it, and sleeps the spare', async () => {
    const provider = fakeProvider();
    const spares = memorySpares();
    const deps: SpareDeps = { provider, kind: ProviderKind.Agent37, spares, host: { spec: '/vercel/feega-0.9.1.tgz' }, env: { SANDBOX_SPARES: '1' }, nowMs: () => provider.clock.nowMs };

    const tally = await keepSpares(deps);

    expect(tally).toEqual({ created: 1, dropped: 0, removed: 0 });
    const [spare] = await spares.list();
    expect(spare.template).toBe(`${TEMPLATE}#/vercel/feega-0.9.1.tgz`);

    const ops = provider.calls.filter((call) => call.name === spare.name).map((call) => call.op);
    expect(ops).toEqual(['create', 'run', 'run', 'sleep']);

    const startScript = ((provider.calls.find((call) => call.op === 'run' && call.name === spare.name)?.args as { args: string[] }).args[1]);
    expect(startScript).toContain('FEEGA_WAIT_ASSIGN=1');
    expect(startScript).toContain('/vercel/feega-0.9.1.tgz');
    expect(startScript).not.toContain('FEEGA_SHARE_');
    expect(startScript).not.toContain('FEEGA_CLOUD_PROJECT');
    expect(startScript).not.toContain('FEEGA_MACHINE_CREDENTIAL');
    expect(startScript).not.toContain('FEEGA_OWN_PLANS');

    const adopted = await machineFor(deps, projectSpec('fs-warm'));
    expect(adopted.adopted).toBe(true);
  });

  it('removes the spare if starting or probing the waiting editor fails', async () => {
    const provider = fakeProvider();
    const spares = memorySpares();
    provider.answer('curl -s -m 2 -o /dev/null http://127.0.0.1:4701/', { exitCode: 1, stdout: '', stderr: '' });
    const deps: SpareDeps = { provider, kind: ProviderKind.Agent37, spares, host: { spec: '/vercel/feega-0.9.1.tgz' }, env: { SANDBOX_SPARES: '1' }, nowMs: () => provider.clock.nowMs };

    await expect(keepSpares(deps)).rejects.toThrow();
    expect(provider.boxes.size).toBe(0);
    expect(await spares.list()).toHaveLength(0);
  });

  it('drops and remakes a spare whose host package differs from deps.host.spec', async () => {
    const provider = fakeProvider();
    const spares = memorySpares();
    await keepSpares({ provider, kind: ProviderKind.Agent37, spares, host: { spec: '/vercel/feega-0.9.1.tgz' }, env: { SANDBOX_SPARES: '1' }, nowMs: () => provider.clock.nowMs });
    const [first] = await spares.list();

    const tally = await keepSpares({ provider, kind: ProviderKind.Agent37, spares, host: { spec: '/vercel/feega-0.9.2.tgz' }, env: { SANDBOX_SPARES: '1' }, nowMs: () => provider.clock.nowMs });

    expect(tally).toEqual({ created: 1, dropped: 1, removed: 1 });
    expect(provider.boxes.has(first.name)).toBe(false);
    const [next] = await spares.list();
    expect(next.template).toBe(`${TEMPLATE}#/vercel/feega-0.9.2.tgz`);
  });

  it('keeps bootstrapScript byte-for-byte identical when not adopting a spare', () => {
    const base = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.9.1' });
    const explicitFalse = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.9.1', useSpare: false });

    expect(explicitFalse).toBe(base);
    expect(base).toContain(`( set -e; ${hostInstall('feega@0.9.1')}; ${hostScript(null, null, FilesWait.Mark)} ) &`);
    expect(base).not.toContain('/__feega/assign');

    const spare = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.9.1', useSpare: true });
    expect(spare).toContain('/__feega/assign');
    expect(spare).toContain('FEEGA_ASSIGN_BODY');
    expect(spare.match(/^unset FEEGA_ASSIGN_BODY$/gm)).toHaveLength(2);
    expect(spare.lastIndexOf('unset FEEGA_ASSIGN_BODY')).toBeLessThan(spare.indexOf('corepack enable'));
  });
});
