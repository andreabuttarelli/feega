import { describe, expect, it } from 'vitest';
import { UseGroup } from '../host/usage/credit-use';
import type { AcpAgent } from '../host/ai/acp-agents';
import { Billing } from '../host/ai/billing';
import { EMPTY_REPORT, dayText, moneyText } from './usage-view';
import { CHART_ALL, CHART_CREDITS, usageChart } from './usage-chart';

const NOW = new Date(2027, 0, 10, 12).getTime();

const agent = (id: string, label: string, billing = Billing.Subscription) => ({ id, label, installed: true, billing }) as AcpAgent;

const AGENTS = [agent('claude', 'Claude Code'), agent('codex', 'Codex', Billing.ByUse), agent('opencode', 'OpenCode')];

const used = (input: number, output = 0, cachedRead = 0, cachedWrite = 0) => ({ input, output, cachedRead, cachedWrite });

const report = {
  ...EMPTY_REPORT,
  tokens: { claude: { '2027-01-02': used(100, 20, 900, 10), '2027-01-09': used(1) }, codex: { '2027-01-09': used(2000) } },
  costs: { claude: { since: '2027-01-02', amounts: { USD: 3 }, days: { '2027-01-02': { USD: 2 }, '2026-01-01': { USD: 1 } } }, codex: { since: '2027-01-09', amounts: { USD: 0.5 }, days: { '2027-01-09': { USD: 0.5 } } } }
};

const chart = (pick: string, by = UseGroup.Day, over = {}) => usageChart({ report: { ...report, ...over }, agents: AGENTS, pick, by, now: NOW });

describe('the graph of what each provider used', () => {
  it('stacks one series per provider, each with its total', () => {
    const { choices, series, labels } = chart(CHART_ALL);

    expect(choices.map(({ label, value }) => [label, value])).toEqual([['all', '3k'], ['Claude Code', '1k'], ['Codex', '2k']]);
    expect(labels).toHaveLength(30);
    expect(series.map(({ name }) => name)).toEqual(['Claude Code', 'Codex']);
    expect(series[0]!.values.at(-9)).toBe(1030);
    expect(new Set(series.map(({ colour }) => colour)).size).toBe(2);
  });

  it('groups by week from Monday and by month', () => {
    expect(chart(CHART_ALL, UseGroup.Week).series[0]!.values.slice(-2)).toEqual([1030, 1]);
    expect(chart(CHART_ALL, UseGroup.Month).series[0]!.values.at(-1)).toBe(1031);
    expect(chart(CHART_ALL, UseGroup.Week).labels).toHaveLength(12);
  });

  it('splits one provider into input, output and cached, with its cost at API prices on a plan', () => {
    const { series, lines } = chart('claude');

    expect(series.map(({ name, values }) => [name, values.reduce((a, b) => a + b, 0)])).toEqual([['input', 101], ['output', 20], ['cached', 910]]);
    expect(lines).toEqual([`${(1031).toLocaleString()} tokens in the last 30 days`, `worth about ${moneyText(2, 'USD')} at API prices`]);
  });

  it('calls it a cost when the provider is paid by use', () => {
    expect(chart('codex').lines).toContain(`cost ${moneyText(0.5, 'USD')}`);
  });

  it('keeps credits in their own view, never added to tokens or dollars', () => {
    const use = { by: UseGroup.Day, periods: [{ start: '2027-01-10', credits: 40 }] };
    const { choices, series, lines } = chart(CHART_CREDITS, UseGroup.Day, { use });

    expect(choices.map(({ label }) => label)).toEqual(['all', 'Claude Code', 'Codex', 'Feega credits']);
    expect(series.map(({ name, values }) => [name, values])).toEqual([['credits', [40]]]);
    expect(lines).toEqual(['40 credits in the last 30 days']);
  });

  it('says in plain words since when it counts, and when there is nothing yet', () => {
    expect(chart(CHART_ALL).notes).toContain(`counting since ${dayText('2027-01-02')}`);
    expect(chart(CHART_ALL, UseGroup.Day, { tokens: {}, costs: {} })).toMatchObject({ choices: [], series: [], notes: ['nothing counted yet, tokens are counted from the next answer'] });
  });

  it('says where a count is partial', () => {
    const tokens = { opencode: { '2027-01-09': used(5) } };

    expect(chart('opencode', UseGroup.Day, { tokens }).notes).toContain('counted only in part: OpenCode');
    expect(chart(CHART_ALL, UseGroup.Day, { tokens: { ...tokens, feega: tokens.opencode } }).notes).toContain('counted only in part: Feega (non Claude models) and OpenCode');
  });

  it('shows the credits when no tokens are counted', () => {
    const use = { by: UseGroup.Day, periods: [{ start: '2027-01-10', credits: 40 }] };

    expect(chart(CHART_ALL, UseGroup.Day, { tokens: {}, costs: {}, use }).pick).toBe(CHART_CREDITS);
  });

  it('tells apart the providers beyond the third by a dashed line', () => {
    const tokens = Object.fromEntries(['feega', 'claude', 'codex', 'opencode'].map((id) => [id, { '2027-01-09': used(1) }]));

    expect(chart(CHART_ALL, UseGroup.Day, { tokens }).series.map(({ dashed }) => Boolean(dashed))).toEqual([false, false, false, true]);
  });
});
