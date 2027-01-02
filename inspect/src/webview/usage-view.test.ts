import { describe, expect, it } from 'vitest';
import { UsageScope } from '../host/usage/usage-desk';
import { EMPTY_REPORT, UsageTone, providerRows, ringOf, RowNote } from './usage-view';

const NOW = Date.parse('2027-01-02T12:00:00.000Z');
const buyUrl = 'https://oh.test/b';
const credits = (monthly: number) => ({ balance: monthly, buyUrl, enabled: true, monthly, monthlyTotal: 100 });
const agent = (id: string, label: string, installed = true) => ({ id, label, installed, install: '', adapter: true });
const AGENTS = [agent('feega', 'Feega'), agent('claude', 'Claude Code'), agent('codex', 'Codex'), agent('opencode', 'OpenCode'), agent('cursor', 'Cursor Agent'), agent('gemini', 'Gemini CLI', false)] as never[];
const limited = (...percents: number[]) => ({ quota: { windows: percents.map((percent) => ({ window: 'PT5H', percent })) }, at: NOW - 60_000 });
const report = (over: Record<string, unknown>) => ({ ...EMPTY_REPORT, ...over });

describe('the ring', () => {
  it('is neutral when nothing is known', () => {
    expect(ringOf(null, AGENTS, EMPTY_REPORT, NOW)).toMatchObject({ percent: null, tone: UsageTone.Neutral, shares: [] });
  });

  it('shows the fullest provider and names each that shares', () => {
    const ring = ringOf(credits(45), AGENTS, report({ agents: { claude: limited(30, 84), codex: limited(18) } }), NOW);

    expect(ring).toMatchObject({ percent: 84, tone: UsageTone.Warn });
    expect(ring.shares).toEqual([{ label: 'Feega', percent: 55 }, { label: 'Claude Code', percent: 84 }, { label: 'Codex', percent: 18 }]);
  });

  it.each([[79, UsageTone.Ok], [80, UsageTone.Warn], [99, UsageTone.Warn], [100, UsageTone.Out]])('at %d%% is %s', (percent, tone) => {
    expect(ringOf(null, AGENTS, report({ agents: { codex: limited(percent) } }), NOW).tone).toBe(tone);
  });

  it('forgets a window that has already reset', () => {
    const stale = { quota: { windows: [{ percent: 90, resetsAt: '2027-01-02T11:00:00.000Z' }] }, at: NOW };

    expect(ringOf(null, AGENTS, report({ agents: { codex: stale } }), NOW).percent).toBeNull();
  });
});

describe('the providers in the panel', () => {
  const rowsOf = (over: Record<string, unknown>) => providerRows(AGENTS, report(over), NOW);

  it('lists the installed agents, each with what it can say', () => {
    expect(rowsOf({}).map(({ label, note }) => [label, note])).toEqual([['Claude Code', RowNote.AfterChat], ['Codex', RowNote.AfterChat], ['OpenCode', RowNote.AfterAnswer], ['Cursor Agent', RowNote.NotShared]]);
  });

  it('does not call usage unshared for a provider whose tokens are counted', () => {
    const tokens = { cursor: { '2027-01-02': { input: 1, output: 1, cachedRead: 0, cachedWrite: 0 } } };

    expect(rowsOf({ tokens }).find(({ id }) => id === 'cursor')!.note).toBe(RowNote.TokensOnly);
  });

  it('says Gemini will show its tokens, never that it shares nothing', () => {
    const gemini = agent('gemini', 'Gemini CLI') as (typeof AGENTS)[number];

    expect(providerRows([gemini], report({}), NOW)[0]!.note).toBe(RowNote.TokensAfterAnswer);
  });

  it('still promises the limits of an agent that shares them once counted', () => {
    const day = { '2027-01-02': { input: 1, output: 1, cachedRead: 0, cachedWrite: 0 } };

    expect(rowsOf({ tokens: { codex: day } }).find(({ id }) => id === 'codex')!.note).toBe(RowNote.AfterChat);
  });

  it('says signed out and no limits only when the agent said so', () => {
    const rows = rowsOf({ agents: { claude: { quota: { windows: [] }, at: NOW }, codex: { signedOut: true, at: NOW } } });

    expect(rows.slice(0, 2).map(({ note }) => note)).toEqual([RowNote.NoLimits, RowNote.SignedOut]);
  });

  it('shows the cost an agent reported and since when', () => {
    const row = rowsOf({ costs: { opencode: { since: '2027-01-02', amounts: { USD: 2.5 } } } })[2]!;

    expect(row.note).toBeUndefined();
    expect(row.cost).toMatchObject({ since: '2027-01-02', amounts: { USD: 2.5 } });
  });

  it('lists no own agent where only Feega credits count', () => {
    expect(rowsOf({ scope: UsageScope.Credits })).toEqual([]);
  });
});
