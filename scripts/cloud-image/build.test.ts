import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { baseSetupScript, opencodeCheck } from '../../src/lib/server/cloud-sandbox/bootstrap';
import { fakeAgent37, type FakeAgent37 } from '../../src/lib/server/cloud-sandbox/testing/fake-agent37';
import type { Http } from '../../src/lib/server/cloud-sandbox/agent37-provider';
import { billedMinutes } from './budget';
import { main, type World } from './cli';
import { installScript } from './recipe';

const KEY = 'sk_live_secretsecretsecret';
const BYTES = Buffer.from('released tarball');
const SHA256 = createHash('sha256').update(BYTES).digest('hex');
const INTEGRITY = `sha512-${createHash('sha512').update(BYTES).digest('base64')}`;
const TEMPLATE = 'feega-base-1-2-3';
const TARBALL = '/vercel/feega-host-1.2.3.tgz';
const MINUTE_MS = 60_000;
const temp = mkdtempSync(join(tmpdir(), 'cloud-image-'));

afterAll(() => rmSync(temp, { recursive: true, force: true }));

type Setup = { fake: FakeAgent37; world: World; out: string[]; err: string[]; signals: EventEmitter };

const healthy = (command: string) => {
  if (command.includes('sha256sum')) {
    return { exit_code: 0, stdout: `${SHA256}  ${TARBALL}\n` };
  }
  if (command.includes('share live')) {
    return { exit_code: 0, stdout: 'ready\n' };
  }

  return undefined;
};

function setup(over: Partial<World> = {}): Setup {
  const fake = fakeAgent37();
  const out: string[] = [];
  const err: string[] = [];
  const signals = new EventEmitter();
  fake.answer = healthy;
  const world: World = {
    http: (url, init) => fake.http(url, init),
    npm: async (args, cwd) => {
      if (args[0] === 'view') {
        return JSON.stringify(INTEGRITY);
      }
      writeFileSync(join(cwd, 'feega-1.2.3.tgz'), BYTES);

      return JSON.stringify([{ filename: 'feega-1.2.3.tgz' }]);
    },
    nowMs: () => fake.clock.nowMs,
    sleep: async (ms) => {
      fake.clock.nowMs += ms;
    },
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    signals,
    limitMs: 15 * MINUTE_MS,
    runId: 'run1',
    ...over
  };

  return { fake, world, out, err, signals };
}

const run = (world: World, args: string[] = ['1.2.3'], env: Record<string, string> = { AGENT37_API_KEY: KEY }) => main(args, env, world);

const lastOf = (lines: string[]) => JSON.parse(lines.at(-1) as string);

const creates = (fake: FakeAgent37) => fake.seen.filter((one) => one.method === 'POST' && one.url.endsWith('/v1/instances'));

const failExec = (fake: FakeAgent37, marker: string) => {
  fake.answer = (command) => (command.includes(marker) ? { exit_code: 1, stdout: '', stderr: `boom ${KEY}` } : healthy(command));
};

describe('building the cloud image', () => {
  it('builds, snapshots, removes the builder, then checks a second machine', async () => {
    const { fake, world, out } = setup();
    const file = join(temp, 'github-output');

    const code = await run(world, ['1.2.3'], { AGENT37_API_KEY: KEY, GITHUB_OUTPUT: file });

    expect(code).toBe(0);
    const steps = fake.seen.map((one) => `${one.method} ${new URL(one.url).pathname.replace(/instances\/[a-z0-9]+/, 'instances/:id')}`);
    const first = (step: string) => steps.indexOf(step);
    expect(first('GET /v1/templates/' + TEMPLATE)).toBeLessThan(first('POST /v1/instances'));
    expect(first('POST /v1/instances/:id/snapshot')).toBeLessThan(first('DELETE /v1/instances/:id'));
    expect(first('DELETE /v1/instances/:id')).toBeLessThan(steps.lastIndexOf('POST /v1/instances'));
    expect(creates(fake).map((one) => one.body?.template)).toEqual(['agent37-base', TEMPLATE]);
    expect(creates(fake).every((one) => String(one.body?.name).startsWith('zz-hosttpl-'))).toBe(true);
    expect(fake.execs.find((one) => one.command.includes('corepack enable'))?.user).toBe('root');
    expect(fake.boxes.size).toBe(0);
    expect(fake.templates.get(TEMPLATE)?.description).toBe(`feega checked sha256:${SHA256}`);
    expect(lastOf(out)).toEqual({ template: TEMPLATE, tarball: TARBALL, sha256: SHA256, version: '1.2.3', minutes: 2, estimatedUsd: 0.000539 });
    expect(readFileSync(file, 'utf8')).toContain(`template=${TEMPLATE}\n`);
  });

  it.each(['v1.2.3', '1.2', '1.2.3-beta.1', 'latest'])('refuses version %s', async (version) => {
    const { fake, world } = setup();

    expect(await run(world, [version])).toBe(2);
    expect(fake.seen).toHaveLength(0);
  });

  it('refuses a tarball that does not match the registry', async () => {
    const { fake, world } = setup();
    const npm = world.npm;
    world.npm = async (args, cwd) => (args[0] === 'view' ? JSON.stringify('sha512-other') : npm(args, cwd));

    expect(await run(world)).toBe(1);
    expect(fake.seen).toHaveLength(0);
  });

  it('plans a dry run without any call', async () => {
    const { fake, world, out } = setup({ npm: async () => Promise.reject(new Error('no npm')) });

    expect(await run(world, ['1.2.3', '--dry-run'], {})).toBe(0);
    expect(fake.seen).toHaveLength(0);
    expect(out.join('\n')).toContain(TEMPLATE);
  });

  it('refuses an existing name before making a machine', async () => {
    const { fake, world, err } = setup();
    fake.templates.set(TEMPLATE, { name: TEMPLATE, scope: 'workspace', status: 'ready', revision: 1, description: `feega checked sha256:${SHA256}` });

    expect(await run(world)).toBe(1);
    expect(creates(fake)).toHaveLength(0);
    expect(fake.templates.has(TEMPLATE)).toBe(true);
    expect(err.join('\n')).toContain('exists');
  });

  it('reuses a checked template without a machine', async () => {
    const { fake, world, out } = setup();
    const file = join(temp, 'reuse-output');
    fake.templates.set(TEMPLATE, { name: TEMPLATE, scope: 'workspace', status: 'ready', revision: 1, description: `feega checked sha256:${SHA256}` });

    expect(await run(world, ['1.2.3', '--reuse'], { AGENT37_API_KEY: KEY, GITHUB_OUTPUT: file })).toBe(0);
    expect(creates(fake)).toHaveLength(0);
    expect(lastOf(out)).toEqual({ template: TEMPLATE, tarball: TARBALL, sha256: SHA256, version: '1.2.3', minutes: 0, estimatedUsd: 0 });
    expect(readFileSync(file, 'utf8')).toContain(`sha256=${SHA256}\n`);
  });

  it.each([null, 'feega unchecked run9', 'feega checked sha256:other'])('does not reuse a template marked %s', async (description) => {
    const { fake, world } = setup();
    fake.templates.set(TEMPLATE, { name: TEMPLATE, scope: 'workspace', status: 'ready', revision: 1, description });

    expect(await run(world, ['1.2.3', '--reuse'])).toBe(1);
    expect(creates(fake)).toHaveLength(0);
    expect(fake.templates.has(TEMPLATE)).toBe(true);
  });

  it.each([
    ['root steps', 'corepack enable'],
    ['upload', 'base64 -d'],
    ['install', 'npm install'],
    ['hash check', 'sha256sum'],
    ['host check', 'share live'],
    ['editor check', "grep -q '\\''feega: editor ready"]
  ])('removes everything it made when the %s fails', async (_stage, marker) => {
    const { fake, world, out, err } = setup();
    failExec(fake, marker);

    expect(await run(world)).toBe(1);
    expect(fake.boxes.size).toBe(0);
    expect(fake.templates.size).toBe(0);
    expect(lastOf(out)).toEqual({ minutes: expect.any(Number), estimatedUsd: expect.any(Number) });
    expect([...out, ...err].join('\n')).not.toContain(KEY);
  });

  it('removes the builder when creating it answers late with an error', async () => {
    const { fake, world } = setup();
    const http: Http = async (url, init) => {
      const reply = await fake.http(url, init);
      if (init.method === 'POST' && url.endsWith('/v1/instances')) {
        throw new Error(`socket closed ${KEY}`);
      }

      return reply;
    };

    expect(await run({ ...world, http })).toBe(1);
    expect(fake.boxes.size).toBe(0);
  });

  const refusing = (fake: FakeAgent37, path: RegExp): Http => async (url, init) =>
    init.method === 'DELETE' && path.test(url) ? { status: 500, json: async () => ({ error: { code: 'broken', message: KEY } }) } : fake.http(url, init);

  it('names a machine it could not remove', async () => {
    const { fake, world, err } = setup();

    expect(await run({ ...world, http: refusing(fake, /instances/) })).toBe(1);
    expect(err.join('\n')).toContain(`LEFTOVER machine zz-hosttpl-build-run1`);
    expect(err.join('\n')).not.toContain(KEY);
  });

  it('names an unchecked template it could not delete', async () => {
    const { fake, world, err } = setup();
    failExec(fake, 'share live');

    expect(await run({ ...world, http: refusing(fake, /templates/) })).toBe(1);
    expect(err.join('\n')).toContain(`UNCHECKED template ${TEMPLATE}`);
  });

  it('never deletes a template another run made', async () => {
    const { fake, world } = setup();
    fake.answer = (command) => {
      if (command.includes('npm install')) {
        fake.templates.set(TEMPLATE, { name: TEMPLATE, scope: 'workspace', status: 'ready', revision: 1, description: 'feega unchecked run2' });
      }

      return healthy(command);
    };

    expect(await run(world)).toBe(1);
    expect(fake.templates.has(TEMPLATE)).toBe(true);
  });

  it.each(['SIGINT', 'SIGTERM'])('cleans up on %s after the snapshot', async (signal) => {
    const { fake, world, signals } = setup();
    fake.answer = (command) => {
      if (command.includes('share live')) {
        signals.emit(signal);
      }

      return healthy(command);
    };

    expect(await run(world)).toBe(130);
    expect(fake.boxes.size).toBe(0);
    expect(fake.templates.size).toBe(0);
  });

  it('deletes the template when interrupted while marking it checked', async () => {
    const { fake, world, signals } = setup();
    const http: Http = async (url, init) => {
      const reply = await fake.http(url, init);
      if (init.method === 'PATCH' && url.includes('/templates/')) {
        signals.emit('SIGINT');
      }

      return reply;
    };

    expect(await run({ ...world, http })).toBe(130);
    expect(fake.templates.size).toBe(0);
    expect(fake.boxes.size).toBe(0);
  });

  it('stops a hanging call at the time limit', async () => {
    const { fake, world, err } = setup({ limitMs: 30 });
    const http: Http = (url, init) => (init.body?.includes('corepack enable') ? new Promise(() => {}) : fake.http(url, init));

    expect(await run({ ...world, http })).toBe(1);
    expect(fake.boxes.size).toBe(0);
    expect(err.join('\n')).toContain('time limit');
  });
});

describe('the spending cap', () => {
  it.each([
    [0, 1],
    [1, 1],
    [MINUTE_MS, 1],
    [MINUTE_MS + 1, 2]
  ])('bills %i ms as %i minutes', (ms, minutes) => {
    expect(billedMinutes(ms)).toBe(minutes);
  });

  it('refuses at start when the worst case is above the cap', async () => {
    const { fake, world, out, err } = setup();

    expect(await run(world, ['1.2.3', '--max-usd', '0.001'])).toBe(1);
    expect(creates(fake)).toHaveLength(0);
    expect(lastOf(out)).toEqual({ minutes: 0, estimatedUsd: 0 });
    expect(err.join('\n')).toContain('cap');
  });

  it('stops before the second machine and deletes the template', async () => {
    const { fake, world, out } = setup();
    fake.answer = (command) => {
      if (command.includes('npm install')) {
        fake.clock.nowMs += 1.5 * MINUTE_MS;
      }

      return healthy(command);
    };

    expect(await run(world, ['1.2.3', '--max-usd', '0.00405'])).toBe(1);
    expect(creates(fake)).toHaveLength(1);
    expect(fake.boxes.size).toBe(0);
    expect(fake.templates.size).toBe(0);
    expect(lastOf(out).minutes).toBe(2);
  });

  it('stops midway when the machine outlives the limit', async () => {
    const { fake, world, out } = setup();
    fake.answer = (command) => {
      if (command.includes('npm install')) {
        fake.clock.nowMs += 20 * MINUTE_MS;
      }

      return healthy(command);
    };

    expect(await run(world)).toBe(1);
    expect(fake.boxes.size).toBe(0);
    expect(fake.templates.size).toBe(0);
    expect(lastOf(out).minutes).toBe(20);
  });

  it.each(['0', '-1', 'lots'])('refuses a cap of %s', async (cap) => {
    const { world } = setup();

    expect(await run(world, ['1.2.3', '--max-usd', cap])).toBe(2);
  });
});

describe('OpenCode in the cloud image', () => {
  const installOf = (script: string) => script.split('\n').find((line) => line.includes('opencode-ai@'));
  const checking = (version: string) => {
    const bin = mkdtempSync(join(temp, 'bin-'));
    writeFileSync(join(bin, 'opencode'), `#!/bin/sh\necho ${version}\n`, { mode: 0o755 });

    return () => execFileSync('bash', ['-c', opencodeCheck()], { env: { PATH: `${bin}:/usr/bin:/bin` }, stdio: 'pipe' });
  };

  it('installs the same pinned version as the base setup', () => {
    expect(installOf(installScript(TARBALL))).toBeDefined();
    expect(installOf(installScript(TARBALL))).toBe(installOf(baseSetupScript('feega@1.2.3')));
  });

  it('accepts only that version', () => {
    const pinned = installOf(installScript(TARBALL))!.split('@').at(-1)!;

    expect(checking(pinned)).not.toThrow();
    expect(checking('0.0.0')).toThrow();
  });

  it('fails the build when the image answers with another version', async () => {
    const { fake, world } = setup();
    failExec(fake, 'opencode --version');

    expect(await run(world)).not.toBe(0);
  });
});
