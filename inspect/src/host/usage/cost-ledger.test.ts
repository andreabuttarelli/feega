import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { costStore } from './cost-ledger';

const setup = () => {
  const path = join(mkdtempSync(join(tmpdir(), 'costs-')), '.feega', 'agent-costs.json');
  let day = '2027-01-02';
  const open = () => costStore(path, () => day);

  return { open, path, on: (next: string) => (day = next) };
};

const reading = (amount: number, over: Record<string, unknown> = {}) => ({ session: 's1', amount, currency: 'USD', carried: false, ...over });

describe('what each agent said a session cost', () => {
  it('counts only what is new in a running total, across restarts', () => {
    const { open, on } = setup();

    open().add('opencode', reading(1));
    open().add('opencode', reading(1.5));
    on('2027-01-03');
    open().add('opencode', reading(1.5, { carried: true }));
    open().add('opencode', reading(2, { carried: true }));

    expect(open().totals()).toEqual({ opencode: { since: '2027-01-02', amounts: { USD: 2 }, days: { '2027-01-02': { USD: 1.5 }, '2027-01-03': { USD: 0.5 } } } });
  });

  it('starts counting a chat from before it was watched without its past', () => {
    const { open } = setup();

    open().add('opencode', reading(9, { carried: true }));
    open().add('opencode', reading(9.25, { carried: true }));

    expect(open().totals().opencode!.amounts).toEqual({ USD: 0.25 });
  });

  it('counts a total that started over from zero', () => {
    const { open } = setup();

    open().add('claude', reading(3));
    open().add('claude', reading(0.5, { carried: true }));

    expect(open().totals().claude!.amounts).toEqual({ USD: 3.5 });
  });

  it('keeps agents and currencies apart, and says nothing before the first cost', () => {
    const { open } = setup();

    expect(open().totals()).toEqual({});
    open().add('opencode', reading(1));
    open().add('goose', reading(2, { currency: 'EUR' }));
    open().add('goose', reading(3, { currency: 'not money', session: 's2' }));

    expect(open().totals()).toMatchObject({ opencode: { since: '2027-01-02', amounts: { USD: 1 } }, goose: { since: '2027-01-02', amounts: { EUR: 2 } } });
  });
});

const used = (model: string, input: number) => [{ model, tokens: { input, output: 2, cachedRead: 3, cachedWrite: 0 } }];

describe('what each agent used in tokens', () => {
  it('adds up by agent, day and model, once per answer', () => {
    const { open, on } = setup();

    open().count('claude', 't1', used('a', 10));
    open().count('claude', 't1', used('a', 10));
    open().count('claude', 't2', [...used('a', 5), ...used('b', 1)]);
    on('2027-01-03');
    open().count('codex', 't3', used('c', 4));

    expect(open().tokens()).toEqual({
      claude: { '2027-01-02': { input: 16, output: 6, cachedRead: 9, cachedWrite: 0 } },
      codex: { '2027-01-03': { input: 4, output: 2, cachedRead: 3, cachedWrite: 0 } }
    });
  });

  it('reads a file written before tokens were counted and keeps its cost', () => {
    const { open, path } = setup();
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ seen: { 'claude:s1': 1 }, days: { claude: { '2027-01-01': { USD: 1 } } } }));

    open().count('claude', 't1', used('a', 10));
    open().add('claude', reading(1.5));

    expect(open().totals().claude!.amounts).toEqual({ USD: 1.5 });
    expect(open().tokens().claude!['2027-01-02']!.input).toBe(10);
  });

  it('keeps numbers, model names and random answer ids only', () => {
    const { open, path } = setup();

    open().count('claude', 't1', used('a', 10));

    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ seen: {}, days: {}, turns: ['t1'], tokens: { claude: { '2027-01-02': { a: { input: 10, output: 2, cachedRead: 3, cachedWrite: 0 } } } } });
  });

  it('loses nothing when two Feega processes write at once', async () => {
    const { open, path } = setup();
    const bundle = join(dirname(dirname(path)), 'writer.mjs');
    await build({
      stdin: { contents: "import { costStore } from './cost-ledger'; const s = costStore(process.argv[2]); for (let i = 0; i < 150; i++) { s.count('claude', process.argv[3] + i, [{ model: 'a', tokens: { input: 1, output: 0, cachedRead: 0, cachedWrite: 0 } }]); }", resolveDir: __dirname, loader: 'ts' },
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: bundle,
      logLevel: 'silent'
    });

    await Promise.all(['x', 'y', 'z'].map((who) => promisify(execFile)(process.execPath, [bundle, path, who])));

    const days = Object.values(open().tokens().claude!);
    expect(days.reduce((sum, day) => sum + day.input, 0)).toBe(450);
  });
});
