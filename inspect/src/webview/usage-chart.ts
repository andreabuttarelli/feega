import type { AcpAgent } from '../host/ai/acp-agents';
import { Billing } from '../host/ai/billing';
import { UseGroup } from '../host/usage/credit-use';
import type { DailyTokens, Money } from '../host/usage/cost-ledger';
import type { Tokens } from '../host/usage/tokens';
import type { UsageReport } from '../host/usage/usage-desk';
import { compact } from './dashboard-charts';
import { FEEGA_ID, dayText, moneyText, periodText } from './usage-view';

export const CHART_ALL = 'all';
export const CHART_CREDITS = 'credits';

export type ChartChoice = { id: string; label: string; value: string; colour?: string };

export type ChartSeries = { name: string; values: number[]; colour: string; dashed?: boolean };

export type UsageChart = { pick: string; choices: ChartChoice[]; labels: string[]; series: ChartSeries[]; lines: string[]; notes: string[]; title: string };

export type ChartAsk = { report: UsageReport; agents: AcpAgent[]; pick: string; by: UseGroup; now: number };

type Provider = { id: string; label: string; colour: string; dashed: boolean; billing?: Billing; days: DailyTokens };

export const CACHED_KIND = 'cached';
const FEEGA_LABEL = 'Feega';
const SOLID_LINES = 3;
const CREDITS_LABEL = 'Feega credits';
const NOTHING_YET = 'nothing counted yet, tokens are counted from the next answer';

const COLOURS = [
  'var(--ui-accent)',
  'var(--ui-orange)',
  'var(--ui-text)',
  'color-mix(in srgb, var(--ui-accent) 45%, white)',
  'var(--ui-text-3)',
  'color-mix(in srgb, var(--ui-orange) 45%, white)'
];

const KINDS: { name: string; of: (tokens: Tokens) => number; colour: string }[] = [
  { name: 'input', of: (t) => t.input, colour: COLOURS[0]! },
  { name: 'output', of: (t) => t.output, colour: COLOURS[1]! },
  { name: CACHED_KIND, of: (t) => t.cachedRead + t.cachedWrite, colour: COLOURS[4]! }
];

const PERIODS: Record<UseGroup, { count: number; words: string; startOf: (day: Date) => Date; back: (start: Date, steps: number) => Date }> = {
  [UseGroup.Day]: { count: 30, words: 'last 30 days', startOf: (d) => d, back: (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n) },
  [UseGroup.Week]: { count: 12, words: 'last 12 weeks', startOf: (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)), back: (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * n) },
  [UseGroup.Month]: { count: 12, words: 'last 12 months', startOf: (d) => new Date(d.getFullYear(), d.getMonth(), 1), back: (d, n) => new Date(d.getFullYear(), d.getMonth() - n, 1) }
};

const PARTIAL: Record<string, string> = {
  opencode: 'OpenCode',
  [FEEGA_ID]: 'Feega (non Claude models)'
};

const dayOf = (date: Date): string => date.toLocaleDateString('en-CA');

const dateOf = (day: string): Date => new Date(`${day}T00:00`);

const totalOf = ({ input, output, cachedRead, cachedWrite }: Tokens): number => input + output + cachedRead + cachedWrite;

const sum = (values: number[]): number => values.reduce((total, each) => total + each, 0);

const startsOf = (by: UseGroup, now: number): string[] => {
  const { count, startOf, back } = PERIODS[by];
  const last = startOf(new Date(now));

  return Array.from({ length: count }, (_, i) => dayOf(back(last, count - 1 - i)));
};

const bucketed = (days: DailyTokens, starts: string[], by: UseGroup, of: (tokens: Tokens) => number): number[] => {
  const values = starts.map(() => 0);
  for (const [day, tokens] of Object.entries(days)) {
    const at = starts.indexOf(dayOf(PERIODS[by].startOf(dateOf(day))));
    if (at < 0) {
      continue;
    }
    values[at]! += of(tokens);
  }

  return values;
};

const providersOf = ({ tokens }: UsageReport, agents: AcpAgent[]): Provider[] => {
  const known = [{ id: FEEGA_ID, label: FEEGA_LABEL, billing: undefined as Billing | undefined }, ...agents.filter(({ id }) => id !== FEEGA_ID)];

  return known.filter(({ id }) => tokens[id]).map(({ id, label, billing }, i) => ({ id, label, billing, days: tokens[id]!, colour: COLOURS[i % COLOURS.length]!, dashed: i >= SOLID_LINES }));
};

export const spentWords = (amounts: Money, billing: Billing | undefined): string => {
  const money = Object.entries(amounts).map(([currency, amount]) => moneyText(amount, currency)).join(', ');

  return billing === Billing.ByUse ? `cost ${money}` : `worth about ${money} at API prices`;
};

const spentSince = (days: Record<string, Money>, from: string): Money => {
  const amounts: Money = {};
  for (const [day, money] of Object.entries(days)) {
    if (day < from) {
      continue;
    }
    for (const [currency, amount] of Object.entries(money)) {
      amounts[currency] = (amounts[currency] ?? 0) + amount;
    }
  }

  return amounts;
};

const partialNote = (providers: Provider[]): string[] => {
  const names = providers.flatMap(({ id }) => (PARTIAL[id] ? [PARTIAL[id]!] : []));

  return names.length ? [`counted only in part: ${names.join(' and ')}`] : [];
};

const countingSince = (providers: Provider[]): string[] => {
  const [first] = providers.flatMap(({ days }) => Object.keys(days)).sort();

  return first ? [`counting since ${dayText(first)}`] : [];
};

const choicesOf = (providers: Provider[], starts: string[], by: UseGroup, credits: number | null): ChartChoice[] => {
  const totals = providers.map(({ days }) => sum(bucketed(days, starts, by, totalOf)));
  const all = providers.length ? [{ id: CHART_ALL, label: CHART_ALL, value: compact(sum(totals)) }] : [];
  const each = providers.map(({ id, label, colour }, i) => ({ id, label, colour, value: compact(totals[i]!) }));

  return [...all, ...each, ...(credits === null ? [] : [{ id: CHART_CREDITS, label: CREDITS_LABEL, value: compact(credits) }])];
};

const creditsView = ({ use }: UsageReport): Pick<UsageChart, 'labels' | 'series' | 'lines' | 'notes' | 'title'> => {
  const { periods, by } = use!;

  return {
    title: 'Feega credits used',
    labels: periods.map(({ start }) => periodText(start, by)),
    series: [{ name: 'credits', values: periods.map((each) => each.credits), colour: COLOURS[0]! }],
    lines: [`${sum(periods.map((each) => each.credits)).toLocaleString()} credits in the ${PERIODS[by].words}`],
    notes: []
  };
};

export function usageChart({ report, agents, pick, by, now }: ChartAsk): UsageChart {
  const providers = providersOf(report, agents);
  const starts = startsOf(by, now);
  const credits = report.use ? sum(report.use.periods.map((each) => each.credits)) : null;
  const choices = choicesOf(providers, starts, by, credits);
  const chosen = choices.some(({ id }) => id === pick) ? pick : (choices[0]?.id ?? CHART_ALL);

  if (chosen === CHART_CREDITS) {
    return { pick: chosen, choices, ...creditsView(report) };
  }

  const one = providers.find(({ id }) => id === chosen);
  const shown = one ? [one] : providers;
  const series = one
    ? KINDS.map(({ name, of, colour }) => ({ name, colour, values: bucketed(one.days, starts, by, of) }))
    : providers.map(({ label, colour, dashed, days }) => ({ name: label, colour, dashed, values: bucketed(days, starts, by, totalOf) }));
  const total = sum(series.flatMap(({ values }) => values));
  const spent = one && one.id !== FEEGA_ID ? spentSince(report.costs[one.id]?.days ?? {}, starts[0]!) : {};
  const notes = [...countingSince(shown), ...partialNote(shown)];

  return {
    pick: chosen,
    choices,
    title: 'Tokens used',
    labels: providers.length ? starts.map((start) => periodText(start, by)) : [],
    series: providers.length ? series : [],
    lines: providers.length ? [`${total.toLocaleString()} tokens in the ${PERIODS[by].words}`, ...(Object.keys(spent).length ? [spentWords(spent, one!.billing)] : [])] : [],
    notes: providers.length ? notes : [NOTHING_YET]
  };
}
