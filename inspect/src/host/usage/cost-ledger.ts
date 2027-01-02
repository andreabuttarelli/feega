import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { feegaHome } from '../feega-home';

export type CostReading = { session: string; amount: number; currency: string; carried: boolean };

export type AgentCost = { since: string; amounts: Record<string, number> };

export type CostStore = { add: (agent: string, reading: CostReading) => void; totals: () => Record<string, AgentCost> };

type Ledger = { seen: Record<string, number>; days: Record<string, Record<string, Record<string, number>>> };

const SESSIONS_KEPT = 1000;
const DAYS_KEPT = 400;
const CURRENCY = /^[A-Z]{3}$/;
const COSTS_FILE = join('.feega', 'agent-costs.json');

export const costsPath = (home: string = feegaHome()): string => join(home, COSTS_FILE);

const readFrom = (path: string): Ledger => {
  try {
    const { seen, days } = JSON.parse(readFileSync(path, 'utf8')) as Partial<Ledger>;

    return { seen: seen ?? {}, days: days ?? {} };
  } catch {
    return { seen: {}, days: {} };
  }
};

const writeTo = (path: string, ledger: Ledger): void => {
  const partial = `${path}.${process.pid}`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(partial, JSON.stringify(ledger));
  renameSync(partial, path);
};

const newSpend = (last: number | undefined, { amount, carried }: CostReading): number => {
  if (last === undefined) {
    return carried ? 0 : amount;
  }

  return amount >= last ? amount - last : amount;
};

const newest = <T>(entries: Record<string, T>, kept: number): Record<string, T> => Object.fromEntries(Object.entries(entries).slice(-kept));

const recorded = (ledger: Ledger, agent: string, reading: CostReading, day: string): Ledger => {
  const key = `${agent}:${reading.session}`;
  const { [key]: last, ...others } = ledger.seen;
  const days = ledger.days[agent] ?? {};
  const today = days[day] ?? {};
  const total = (today[reading.currency] ?? 0) + newSpend(last, reading);

  return {
    seen: newest({ ...others, [key]: reading.amount }, SESSIONS_KEPT),
    days: { ...ledger.days, [agent]: newest({ ...days, [day]: { ...today, [reading.currency]: total } }, DAYS_KEPT) }
  };
};

const totalOf = (days: Record<string, Record<string, number>>): AgentCost => {
  const amounts: Record<string, number> = {};
  for (const day of Object.values(days)) {
    for (const [currency, amount] of Object.entries(day)) {
      amounts[currency] = (amounts[currency] ?? 0) + amount;
    }
  }

  return { since: Object.keys(days).sort()[0]!, amounts };
};

const localDay = (): string => new Date().toLocaleDateString('en-CA');

export function costStore(path: string = costsPath(), today: () => string = localDay): CostStore {
  const add = (agent: string, reading: CostReading) => {
    if (!Number.isFinite(reading.amount) || reading.amount < 0 || !CURRENCY.test(reading.currency)) {
      return;
    }
    writeTo(path, recorded(readFrom(path), agent, reading, today()));
  };

  const totals = () => Object.fromEntries(Object.entries(readFrom(path).days).map(([agent, days]) => [agent, totalOf(days)]));

  return { add, totals };
}
