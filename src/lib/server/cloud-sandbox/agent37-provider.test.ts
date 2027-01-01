import { describe, expect, it } from 'vitest';
import { MachineSize } from '$lib/machine-rates';
import { Agent37Error, Agent37Region, CannotBroker, Unsupported, agent37Provider, commandLine, networkOf } from './agent37-provider';
import { networkPolicyOf } from './policy';
import { NoRoom, NotRunning, RunState, type CreateSpec } from './provider';
import { AGENT37_IDLE_SECONDS } from './limits';
import { fakeAgent37 } from './testing/fake-agent37';

const KEY = 'sk_live_test';
const TOKEN = 'ghs_secret';
const TAGS = { app: 'feega-sandbox', org: 'org-1', project: 'proj-1' };
const TIMEOUT_MS = 300_000;

const open = () => {
  const fake = fakeAgent37();
  const provider = agent37Provider({ http: fake.http, key: KEY, region: Agent37Region.Eu, nowMs: () => fake.clock.nowMs });

  return { fake, provider };
};

const spec = (over: Partial<CreateSpec> = {}): CreateSpec => ({ name: 'fs-a', tags: TAGS, timeoutMs: TIMEOUT_MS, networkPolicy: networkPolicyOf({ github: null }), ...over });

describe('the Agent37 provider, create', () => {
  it('says there is no room when Agent37 refuses another machine for its memory limit', async () => {
    const { fake, provider } = open();
    fake.failNext = { status: 409, code: 'instance_limit_reached' };

    await expect(provider.create(spec())).rejects.toBeInstanceOf(NoRoom);
  });

  it('keeps any other failure of create as it is', async () => {
    const { fake, provider } = open();
    fake.failNext = { status: 500, code: 'internal' };

    await expect(provider.create(spec())).rejects.toBeInstanceOf(Agent37Error);
  });

  it('blanks the platform managed token, so the agent user cannot read a credential that spends our wallet', async () => {
    const { fake, provider } = open();

    await provider.create(spec());

    expect(fake.seen[0].body).toMatchObject({ env: { AGENT37_MANAGED_TOKEN: '' } });
  });

  it('creates a full VM at the shape Feega runs, in the chosen region, and keys the call by name', async () => {
    const { fake, provider } = open();

    const view = await provider.create(spec());

    const call = fake.seen[0];
    expect(call.url).toBe('https://api.agent37.com/v1/instances');
    expect(call.headers).toMatchObject({ Authorization: `Bearer ${KEY}`, 'Idempotency-Key': 'fs-a' });
    expect(call.body).toMatchObject({ type: 'vm', region: 'eu', name: 'fs-a', template: 'agent37-base', resources: { cpu: 2, memory: 4, disk: 10 }, network: 'allow-all', auto_sleep: true, idle_timeout_seconds: AGENT37_IDLE_SECONDS });
    expect(view).toMatchObject({ name: 'fs-a', state: RunState.Running, deadlineMs: fake.clock.nowMs + TIMEOUT_MS });
  });

  it('stores the tags and the deadline as metadata', async () => {
    const { fake, provider } = open();

    await provider.create(spec());

    expect(fake.seen[0].body?.metadata).toEqual({ ...TAGS, feega_deadline_ms: String(fake.clock.nowMs + TIMEOUT_MS) });
  });

  it('creates from the template it is configured with and ignores a Vercel snapshot id', async () => {
    const fake = fakeAgent37();
    const provider = agent37Provider({ http: fake.http, key: KEY, region: Agent37Region.Eu, nowMs: () => fake.clock.nowMs, template: 'feega-base-0-9-1' });

    await provider.create(spec({ baseSnapshotId: 'snap_vercel_1' }));

    expect(fake.seen.map((call) => call.body?.template)).toEqual(['feega-base-0-9-1']);
  });

  it('fails when its template is gone instead of starting a machine without the host', async () => {
    const fake = fakeAgent37();
    const provider = agent37Provider({ http: fake.http, key: KEY, region: Agent37Region.Eu, nowMs: () => fake.clock.nowMs, template: 'gone-template' });

    await expect(provider.create(spec())).rejects.toMatchObject({ status: 404 });
    expect(fake.seen.map((call) => call.body?.template)).toEqual(['gone-template']);
  });

  it('surfaces an empty wallet as a typed error', async () => {
    const { fake, provider } = open();
    fake.failNext = { status: 402, code: 'insufficient_balance' };

    await expect(provider.create(spec())).rejects.toMatchObject({ status: 402, code: 'insufficient_balance' });
  });

  it('refuses a policy that would put a GitHub token in the request, so no token reaches the platform', async () => {
    const { fake, provider } = open();
    const brokered = networkPolicyOf({ github: { token: TOKEN, repo: 'acme/shop', sha: 'abc123' } });

    await expect(provider.create(spec({ networkPolicy: brokered }))).rejects.toBeInstanceOf(CannotBroker);
    expect(JSON.stringify(fake.seen)).not.toContain(TOKEN);
    expect(fake.boxes.size).toBe(0);
  });
});

describe('the Agent37 network policy', () => {
  it('maps deny-all, and allow-all when there is no credential to broker', () => {
    expect(networkOf('deny-all')).toBe('deny-all');
    expect(networkOf(networkPolicyOf({ github: null }))).toBe('allow-all');
  });

  it('retargets a running instance and refuses a brokered policy there too', async () => {
    const { fake, provider } = open();
    await provider.create(spec());

    await provider.retarget('fs-a', 'deny-all');

    expect([...fake.boxes.values()][0].network).toBe('deny-all');
    await expect(provider.retarget('fs-a', networkPolicyOf({ github: { token: TOKEN, repo: 'a/b', sha: 'abc123' } }))).rejects.toBeInstanceOf(CannotBroker);
  });
});

describe('the Agent37 provider, lifecycle', () => {
  it('resizes a machine, keeps its disk and accepts a resize that already happened', async () => {
    const { fake, provider } = open();
    await provider.create(spec());

    await provider.resize!('fs-a', MachineSize.FourCpuSixteenGb);
    await provider.resize!('fs-a', MachineSize.FourCpuSixteenGb);

    expect([...fake.boxes.values()][0].resources).toEqual({ cpu: 4, memory: 16, disk: 10 });
  });

  it('reports a missing name as missing and a created one as running', async () => {
    const { provider } = open();

    expect((await provider.view('fs-a')).state).toBe(RunState.Missing);
    await provider.create(spec());
    expect((await provider.view('fs-a')).state).toBe(RunState.Running);
  });

  it('finds an instance made by another process through the list', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    const other = agent37Provider({ http: fake.http, key: KEY, region: Agent37Region.Eu, nowMs: () => fake.clock.nowMs });

    expect((await other.view('fs-a')).state).toBe(RunState.Running);
  });

  it('treats sleeping as stopped, so the reaper closes the row', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    [...fake.boxes.values()][0].status = 'sleeping';

    expect((await provider.view('fs-a')).state).toBe(RunState.Stopped);
  });

  it('stops a running instance, and does nothing for a stopped or unknown one', async () => {
    const { fake, provider } = open();
    await provider.create(spec());

    await provider.stop('fs-a');
    await provider.stop('fs-a');
    await provider.stop('nobody');

    expect(fake.seen.filter((call) => call.url.endsWith('/stop'))).toHaveLength(1);
  });

  it('leaves a sleeping instance alone: it already bills disk only, and a stop would race its checkpoint', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    [...fake.boxes.values()][0].status = 'sleeping';

    await provider.stop('fs-a');

    expect(fake.seen.filter((call) => call.url.endsWith('/stop'))).toHaveLength(0);
  });

  it('removes an instance, and is quiet about one already gone', async () => {
    const { fake, provider } = open();
    await provider.create(spec());

    await provider.remove('fs-a');
    await provider.remove('fs-a');

    expect(fake.boxes.size).toBe(0);
  });

  it('extends the deadline and counts as activity, so the idle timer does not sleep a live session', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    fake.clock.nowMs += 60_000;

    const view = await provider.extend('fs-a', TIMEOUT_MS);

    const deadlineMs = fake.clock.nowMs - 60_000 + 2 * TIMEOUT_MS;
    expect(view.deadlineMs).toBe(deadlineMs);
    expect(fake.execs.at(-1)?.command).toBe('true');
    expect([...fake.boxes.values()][0].metadata).toMatchObject({ ...TAGS, feega_deadline_ms: String(deadlineMs) });
  });

  it('adds to the time left, so a person who keeps working never ends up with less', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    const deadlineMs = fake.clock.nowMs + TIMEOUT_MS;
    fake.clock.nowMs += 60_000;

    const view = await provider.extend('fs-a', 60_000);

    expect(view.deadlineMs).toBe(deadlineMs + 60_000);
  });

  it('counts from now once the deadline is past', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    fake.clock.nowMs += 2 * TIMEOUT_MS;

    const view = await provider.extend('fs-a', TIMEOUT_MS);

    expect(view.deadlineMs).toBe(fake.clock.nowMs + TIMEOUT_MS);
  });

  it('keeps its own idle sleep far beyond the lease, because a person working through the relay moves no bytes on the instance URLs', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    [...fake.boxes.values()][0].idle_timeout_seconds = 300;

    await provider.extend('fs-a', TIMEOUT_MS);

    expect([...fake.boxes.values()][0].idle_timeout_seconds).toBe(AGENT37_IDLE_SECONDS);
  });

  it('refuses to extend, run or write on an instance that is not running, without waking it', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    [...fake.boxes.values()][0].status = 'sleeping';

    await expect(provider.extend('fs-a', 1000)).rejects.toBeInstanceOf(NotRunning);
    await expect(provider.run('fs-a', { cmd: 'ls' })).rejects.toBeInstanceOf(NotRunning);
    await expect(provider.write('fs-a', '/tmp/x', 'x')).rejects.toBeInstanceOf(NotRunning);
    expect(fake.execs).toHaveLength(0);
  });
});

describe('the Agent37 provider, commands and files', () => {
  it('runs a command on the machine plane with the raw key header and returns its result', async () => {
    const { fake, provider } = open();
    await provider.create(spec());

    const result = await provider.run('fs-a', { cmd: 'node', args: ['--version'] });

    const call = fake.seen.at(-1)!;
    expect(call.url).toMatch(/^https:\/\/sandbox\.agent37\.app\/v1\/instances\/ab12cd34\d{2}\/exec$/);
    expect(call.headers['X-Agent37-Key']).toBe(KEY);
    expect(call.headers.Authorization).toBeUndefined();
    expect(result).toEqual({ exitCode: 0, stdout: 'out\n', stderr: '' });
  });

  it('starts a detached command in the background', async () => {
    const { fake, provider } = open();
    await provider.create(spec());

    const result = await provider.run('fs-a', { cmd: 'bash', args: ['-c', 'sleep 1'], detached: true });

    expect(fake.execs.at(-1)?.background).toBe(true);
    expect(result).toEqual({ exitCode: null, stdout: '', stderr: '' });
  });

  it('builds a shell line that keeps arguments, env values and the directory intact', () => {
    const line = commandLine({ cmd: 'bash', args: ['-c', "echo 'hi' && ls"], env: { TOKEN: "a'b" }, cwd: '/home/node/app dir' });

    expect(line).toBe(`cd '/home/node/app dir' && exec env TOKEN='a'\\''b' bash '-c' 'echo '\\''hi'\\'' && ls'`);
  });

  it('refuses an environment name the shell could not take', () => {
    expect(() => commandLine({ cmd: 'ls', env: { 'A B': '1' } })).toThrow(Unsupported);
  });

  it('writes a file in chunks that stay under the argument limit, first truncating', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    const content = new Uint8Array(150_000).fill(7);

    await provider.write('fs-a', '/tmp/host.tgz', content);

    const lines = fake.execs.map((one) => one.command);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("base64 -d > '/tmp/host.tgz'");
    expect(lines[1]).toContain("base64 -d >> '/tmp/host.tgz'");
    expect(Math.max(...lines.map((line) => line.length))).toBeLessThan(100_000);
  });

  it('fails the write when a chunk exits non-zero', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    fake.execExit.code = 1;

    await expect(provider.write('fs-a', '/tmp/x', 'x')).rejects.toBeInstanceOf(Agent37Error);
  });

  it('skips GET on run and write right after a confirmed running state', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    await provider.view('fs-a');
    fake.seen.length = 0;

    await provider.run('fs-a', { cmd: 'echo', args: ['hi'] });
    await provider.write('fs-a', '/tmp/a', 'a');

    expect(fake.seen.filter((call) => call.method === 'GET')).toHaveLength(0);
    expect(fake.execs).toHaveLength(2);
  });

  it('re-checks with GET after the running confirmation expires', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    fake.clock.nowMs += 6_000;
    fake.seen.length = 0;

    await provider.run('fs-a', { cmd: 'ls' });

    expect(fake.seen.filter((call) => call.method === 'GET')).toHaveLength(1);
  });

  it('drops the running confirmation on stop, sleep, remove, start and exec error', async () => {
    const { fake, provider } = open();
    await provider.create(spec());

    await provider.stop('fs-a');
    fake.seen.length = 0;
    await expect(provider.run('fs-a', { cmd: 'ls' })).rejects.toBeInstanceOf(NotRunning);
    expect(fake.seen.filter((call) => call.method === 'GET')).toHaveLength(1);

    await provider.start('fs-a');
    await provider.sleep('fs-a');
    fake.seen.length = 0;
    await expect(provider.run('fs-a', { cmd: 'ls' })).rejects.toBeInstanceOf(NotRunning);
    expect(fake.seen.filter((call) => call.method === 'GET')).toHaveLength(1);

    await provider.start('fs-a');
    fake.failNext = { status: 500, code: 'exec_failed' };
    await expect(provider.run('fs-a', { cmd: 'ls' })).rejects.toBeInstanceOf(Agent37Error);
    fake.seen.length = 0;
    await provider.run('fs-a', { cmd: 'ls' });
    expect(fake.seen.filter((call) => call.method === 'GET')).toHaveLength(1);

    await provider.remove('fs-a');
    fake.seen.length = 0;
    await expect(provider.run('fs-a', { cmd: 'ls' })).rejects.toBeInstanceOf(NotRunning);
    expect(fake.seen.filter((call) => call.method === 'GET')).toHaveLength(1);
  });
});

describe('the Agent37 provider, accounting and listing', () => {
  it('books one session from the start and stop events', async () => {
    const { fake, provider } = open();
    await provider.create(spec());
    const startedAtMs = Math.floor(fake.clock.nowMs / 1000) * 1000;
    fake.clock.nowMs += 600_000;
    await provider.stop('fs-a');

    const [session] = await provider.sessions('fs-a');

    expect(session).toMatchObject({ startedAtMs, stoppedAtMs: startedAtMs + 600_000, durationMs: 600_000, activeCpuMs: null });
  });

  it('leaves a running session open', async () => {
    const { provider } = open();
    await provider.create(spec());

    const [session] = await provider.sessions('fs-a');

    expect(session).toMatchObject({ stoppedAtMs: null, durationMs: null });
  });

  it('reports the reserved disk as stored bytes, and none for an unknown name', async () => {
    const { provider } = open();
    await provider.create(spec());

    expect(await provider.snapshotBytes('fs-a')).toBe(10_000_000_000);
    expect(await provider.snapshotBytes('nobody')).toBe(0);
  });

  it('lists by tag from metadata and hides the internal deadline key', async () => {
    const { provider } = open();
    await provider.create(spec());
    await provider.create(spec({ name: 'fs-b', tags: { app: 'other' } }));

    expect(await provider.tagged({ app: 'feega-sandbox' })).toEqual(['fs-a']);
    const everything = await provider.all();
    expect(everything.map((one) => one.name).sort()).toEqual(['fs-a', 'fs-b']);
    expect(everything.find((one) => one.name === 'fs-a')?.tags).toEqual(TAGS);
  });

  it('has no snapshots', async () => {
    const { provider } = open();

    expect(await provider.snapshots()).toEqual([]);
    await expect(provider.dropSnapshot('x')).rejects.toBeInstanceOf(Unsupported);
  });
});
