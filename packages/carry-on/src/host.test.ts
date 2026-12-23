import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { SendResult } from './answer';
import { Sent } from './carry';
import { Consent, type ConsentStore } from './consent';
import { carryHost, clockOf, summaryOf, whenOf, type CarryApi, type NewerWire } from './host';
import { realRepo, type RealRepo } from './testing/real-repo';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
const CLOCK = /^(today|[A-Z][a-z]+|\d+ [A-Z][a-z]+) \d\d:\d\d$/;
const TUESDAY = Date.UTC(2026, 11, 22, 12, 0, 0);
const BOARD = '.feega/boards/home/board.json';
const repos: RealRepo[] = [];

afterEach(() => repos.splice(0).forEach((repo) => repo.discard()));

const file = (path: string, text: string) => ({ path, mode: '100644', base64: Buffer.from(text).toString('base64') });

function world(newer: (base: string) => NewerWire | null = () => null) {
  const repo = realRepo({ 'a.txt': 'a\n', 'b.txt': 'b\n' });
  repos.push(repo);
  const base = repo.sync(['rev-parse', 'HEAD']).trim();
  const sent: unknown[] = [];
  const asked: { project: string; place: string; afterMs: number }[] = [];
  const api: CarryApi = {
    snapshot: async (body) => (sent.push(body), { sent: Sent.Saved, notice: null } as SendResult),
    newer: async (ask) => (asked.push(ask), newer(base))
  };
  const answer = { consent: Consent.On, enabled: true, project: 'p1' as string | null };
  const consent: ConsentStore = { read: () => answer.consent, write: (value) => void (answer.consent = value) };
  const host = carryHost({
    cwd: repo.dir,
    gitDir: join(repo.dir, '.git'),
    launch: [],
    place: 'laptop-0001',
    project: () => answer.project,
    api,
    consent,
    enabled: () => answer.enabled,
    told: () => undefined,
    setTimer: () => null,
    clearTimer: () => undefined,
    nowMs: () => NOW
  });

  return { repo, base, host, api, sent, asked, answer };
}

describe('telling a computer about work done elsewhere', () => {
  it('offers the work that is newer, with the files in plain words', async () => {
    const { host, asked } = world((base) => ({ from: 'Cloud', atMs: TUESDAY, base, files: [file(BOARD, '{}\n'), file('a.txt', 'cloud\n')] }));

    const offer = await host.check();

    expect(offer).toMatchObject({ from: 'Cloud', paths: [BOARD, 'a.txt'], summary: '1 board and 1 file' });
    expect(asked).toEqual([{ project: 'p1', place: 'laptop-0001', afterMs: 0 }]);
  });

  it('offers nothing while the setting is off, nor without a signed in project, nor when nothing is newer', async () => {
    const off = world((base) => ({ from: 'Cloud', atMs: TUESDAY, base, files: [file('a.txt', 'x\n')] }));
    off.answer.enabled = false;
    const unknown = world((base) => ({ from: 'Cloud', atMs: TUESDAY, base, files: [file('a.txt', 'x\n')] }));
    unknown.answer.project = null;

    expect(await off.host.check()).toBeNull();
    expect(await unknown.host.check()).toBeNull();
    expect(await world().host.check()).toBeNull();
  });

  it('offers nothing that starts from a commit this computer does not have', async () => {
    const { host } = world(() => ({ from: 'Cloud', atMs: TUESDAY, base: 'f'.repeat(40), files: [file('a.txt', 'x\n')] }));

    expect(await host.check()).toBeNull();
  });

  it('does not offer again what the person put off', async () => {
    const { host, asked } = world((base) => ({ from: 'Cloud', atMs: TUESDAY, base, files: [file('a.txt', 'x\n')] }));
    await host.check();

    host.later();
    await host.check();

    expect(asked[1].afterMs).toBe(TUESDAY);
  });

  it('brings the work in on a yes and takes it back on an undo', async () => {
    const { repo, host } = world((base) => ({ from: 'Cloud', atMs: TUESDAY, base, files: [file('a.txt', 'cloud\n'), file('new.txt', 'new\n'), { path: 'b.txt', deleted: true }] }));
    await host.check();

    const brought = await host.bring();

    expect(readFileSync(join(repo.dir, 'a.txt'), 'utf8')).toBe('cloud\n');
    expect(readFileSync(join(repo.dir, 'new.txt'), 'utf8')).toBe('new\n');
    expect(existsSync(join(repo.dir, 'b.txt'))).toBe(false);
    expect(brought?.sentences).toEqual(['a.txt changed in Cloud.', 'b.txt was deleted in Cloud.', 'new.txt changed in Cloud.']);

    await host.undo();

    expect(readFileSync(join(repo.dir, 'a.txt'), 'utf8')).toBe('a\n');
    expect(readFileSync(join(repo.dir, 'b.txt'), 'utf8')).toBe('b\n');
    expect(existsSync(join(repo.dir, 'new.txt'))).toBe(false);
  });

  it('keeps both versions when the file changed here too', async () => {
    const { repo, host } = world((base) => ({ from: 'Cloud', atMs: TUESDAY, base, files: [file('a.txt', 'cloud\n')] }));
    repo.write('a.txt', 'here\n');
    await host.check();

    const brought = await host.bring();

    expect(readFileSync(join(repo.dir, 'a.txt'), 'utf8')).toBe('here\n');
    expect(readFileSync(join(repo.dir, 'a.from-cloud.txt'), 'utf8')).toBe('cloud\n');
    expect(brought?.clashes).toEqual([{ path: 'a.txt', copy: 'a.from-cloud.txt', name: 'a.txt', here: { at: expect.stringMatching(CLOCK), lines: ['here'] }, there: { at: expect.stringMatching(CLOCK), lines: ['cloud'] } }]);
  });

  it('brings nothing in when there is no offer', async () => {
    expect(await world().host.bring()).toBeNull();
  });
});

describe('the words about work done elsewhere', () => {
  it('counts boards, flows and files, and nothing that is zero', () => {
    expect(summaryOf([BOARD, '.feega/boards/home/img.png', '.feega/boards/two/board.json', '.feega/flows/a.json', 'src/x.ts', 'src/y.ts'])).toBe('2 boards, 1 flow and 2 files');
    expect(summaryOf(['src/x.ts'])).toBe('1 file');
  });

  it('says the day within a week and the date after that', () => {
    expect(whenOf(TUESDAY, NOW)).toBe('Tuesday');
    expect(clockOf(NOW - 60_000, NOW)).toMatch(/^today \d\d:\d\d$/);
    expect(clockOf(TUESDAY, NOW)).toMatch(/^Tuesday \d\d:\d\d$/);
    expect(whenOf(Date.UTC(2026, 10, 1, 12), NOW)).toBe('1 Nov');
  });
});
