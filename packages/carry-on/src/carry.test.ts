import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { startCarry, Sent, type CarryPorts } from './carry';
import { Consent } from './consent';
import { PAUSE_MS } from './scheduler';
import { realRepo, type RealRepo } from './testing/real-repo';
import type { SnapshotBody } from './wire';

const BOARD = '.feega/boards/home/board.json';
const WAIT_MS = 20;
const WAIT_TRIES = 300;

let scratch = '';
let launch: string[] = [];
const repos: RealRepo[] = [];

beforeAll(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'feega-carry-'));
  const outfile = join(scratch, 'worker.mjs');
  await build({ entryPoints: [join(__dirname, 'worker-main.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
  launch = [process.execPath, outfile];
});

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

afterEach(() => repos.splice(0).forEach((repo) => repo.discard()));

function setup(sends: Sent[] = []) {
  const repo = realRepo({ 'a.txt': 'a\n' });
  repos.push(repo);
  const base = repo.sync(['rev-parse', 'HEAD']).trim();
  const bodies: SnapshotBody[] = [];
  const answer = { consent: Consent.On };
  const timers: { fn: () => void; ms: number }[] = [];
  const ports: CarryPorts = {
    cwd: repo.dir,
    gitDir: join(repo.dir, '.git'),
    launch,
    project: () => 'p1',
    place: 'laptop-1',
    consent: () => answer.consent,
    base: async () => base,
    send: async (body) => {
      bodies.push(body);

      return sends.shift() ?? Sent.Saved;
    },
    setTimer: (fn, ms) => {
      const timer = { fn, ms };
      timers.push(timer);

      return timer;
    },
    clearTimer: (handle) => void timers.splice(timers.indexOf(handle as never), 1)
  };
  const fireTimer = () => timers.shift()?.fn();
  const sentCount = async (count: number) => {
    for (let tries = 0; bodies.length < count && tries < WAIT_TRIES; tries++) {
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    }
  };

  return { repo, base, bodies, timers, ports, answer, fireTimer, sentCount };
}

describe('carrying the work of a computer in the background', () => {
  it('sends the work after the pause, and only then', async () => {
    const { repo, ports, bodies, timers, fireTimer, sentCount } = setup();
    const carry = startCarry(ports);
    repo.write(BOARD, 'board\n');

    carry.changed();

    expect(timers.map((timer) => timer.ms)).toEqual([PAUSE_MS]);
    expect(bodies).toHaveLength(0);
    fireTimer();
    await sentCount(1);
    expect(bodies[0].files.map((file) => file.path)).toEqual([BOARD]);
    carry.stop();
  });

  it('does not send the same work twice', async () => {
    const { repo, ports, bodies, fireTimer, sentCount } = setup();
    const carry = startCarry(ports);
    repo.write(BOARD, 'board\n');
    carry.changed();
    fireTimer();
    await sentCount(1);
    for (let tries = 0; carry.running() && tries < WAIT_TRIES; tries++) {
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    }

    carry.changed();
    fireTimer();
    for (let tries = 0; !carry.running() && tries < WAIT_TRIES; tries++) {
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    }
    for (let tries = 0; carry.running() && tries < WAIT_TRIES; tries++) {
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    }

    expect(bodies).toHaveLength(1);
    carry.stop();
  });

  it('sends again what the server refused for a reason that may pass', async () => {
    const { repo, ports, bodies, timers, fireTimer, sentCount } = setup([Sent.TryLater]);
    const carry = startCarry(ports);
    repo.write(BOARD, 'board\n');
    carry.changed();
    fireTimer();
    await sentCount(1);
    for (let tries = 0; timers.length === 0 && tries < WAIT_TRIES; tries++) {
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    }

    fireTimer();
    await sentCount(2);

    expect(bodies).toHaveLength(2);
    carry.stop();
  });

  it('sends nothing while git is busy with the person', async () => {
    const { repo, ports, bodies, timers, fireTimer } = setup();
    const carry = startCarry(ports);
    repo.write(BOARD, 'board\n');
    repo.write('.git/rebase-merge/x', '');
    carry.changed();

    fireTimer();
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(bodies).toHaveLength(0);
    expect(timers).toHaveLength(1);
    carry.stop();
  });

  it('sends nothing until the person has said yes for the project', async () => {
    const { repo, ports, answer, bodies, fireTimer, sentCount } = setup();
    answer.consent = Consent.Unasked;
    const carry = startCarry(ports);
    repo.write(BOARD, 'board\n');
    carry.changed();

    fireTimer();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(bodies).toHaveLength(0);

    answer.consent = Consent.On;
    carry.changed();
    fireTimer();
    await sentCount(1);

    expect(bodies).toHaveLength(1);
    carry.stop();
  });

  it('sends nothing while the switch is off', async () => {
    const { repo, ports, answer, bodies, fireTimer } = setup();
    answer.consent = Consent.Off;
    const carry = startCarry(ports);
    repo.write(BOARD, 'board\n');
    carry.changed();

    fireTimer();
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(bodies).toHaveLength(0);
    carry.stop();
  });
});
