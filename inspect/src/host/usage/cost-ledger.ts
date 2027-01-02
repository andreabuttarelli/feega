import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { feegaHome } from '../feega-home';
import { locked } from './ledger-lock';
import { counted, programOf, type ModelTokens, type Tokens, type TurnUsage } from './tokens';

export type CostReading = { session: string; amount: number; currency: string; carried: boolean };

export type Money = Record<string, number>;

export type AgentCost = { since: string; amounts: Money; days: Record<string, Money> };

export type DailyTokens = Record<string, Tokens>;

export type CostStore = {
  add: (agent: string, reading: CostReading) => void;
  totals: () => Record<string, AgentCost>;
  count: (agent: string, turn: string, used: ModelTokens[]) => void;
  tokens: () => Record<string, DailyTokens>;
};

type ByModel = Record<string, Tokens>;

type Ledger = {
  seen: Record<string, number>;
  days: Record<string, Record<string, Money>>;
  turns?: string[];
  tokens?: Record<string, Record<string, ByModel>>;
};

const SESSIONS_KEPT = 1000;
const DAYS_KEPT = 400;
const TURNS_KEPT = 1000;
const CURRENCY = /^[A-Z]{3}$/;
const COSTS_FILE = join('.feega', 'agent-costs.json');

export const costsPath = (home: string = feegaHome()): string => join(home, COSTS_FILE);

const readFrom = (path: string): Ledger => {
  try {
    const { seen, days, turns, tokens } = JSON.parse(readFileSync(path, 'utf8')) as Partial<Ledger>;

    return { seen: seen ?? {}, days: days ?? {}, ...(turns && { turns }), ...(tokens && { tokens }) };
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
    ...ledger,
    seen: newest({ ...others, [key]: reading.amount }, SESSIONS_KEPT),
    days: { ...ledger.days, [agent]: newest({ ...days, [day]: { ...today, [reading.currency]: total } }, DAYS_KEPT) }
  };
};

const NO_TOKENS: Tokens = { input: 0, output: 0, cachedRead: 0, cachedWrite: 0 };

export const addedTokens = (to: Tokens, more: Tokens): Tokens => ({
  input: to.input + more.input,
  output: to.output + more.output,
  cachedRead: to.cachedRead + more.cachedRead,
  cachedWrite: to.cachedWrite + more.cachedWrite
});

const counting = (ledger: Ledger, agent: string, turn: string, used: ModelTokens[], day: string): Ledger => {
  const turns = ledger.turns ?? [];
  const days = ledger.tokens?.[agent] ?? {};
  const models = { ...days[day] };
  for (const { model, tokens } of used) {
    models[model] = addedTokens(models[model] ?? NO_TOKENS, tokens);
  }

  return {
    ...ledger,
    turns: [...turns, turn].slice(-TURNS_KEPT),
    tokens: { ...ledger.tokens, [agent]: newest({ ...days, [day]: models }, DAYS_KEPT) }
  };
};

const dailyOf = (days: Record<string, ByModel>): DailyTokens => Object.fromEntries(Object.entries(days).map(([day, models]) => [day, Object.values(models).reduce(addedTokens, NO_TOKENS)]));

const totalOf = (days: Record<string, Money>): AgentCost => {
  const amounts: Record<string, number> = {};
  for (const day of Object.values(days)) {
    for (const [currency, amount] of Object.entries(day)) {
      amounts[currency] = (amounts[currency] ?? 0) + amount;
    }
  }

  return { since: Object.keys(days).sort()[0]!, amounts, days };
};

const localDay = (): string => new Date().toLocaleDateString('en-CA');

export function costStore(path: string = costsPath(), today: () => string = localDay): CostStore {
  const add = (agent: string, reading: CostReading) => {
    if (!Number.isFinite(reading.amount) || reading.amount < 0 || !CURRENCY.test(reading.currency)) {
      return;
    }
    locked(path, () => writeTo(path, recorded(readFrom(path), agent, reading, today())));
  };

  const totals = () => Object.fromEntries(Object.entries(readFrom(path).days).map(([agent, days]) => [agent, totalOf(days)]));

  const count = (agent: string, turn: string, used: ModelTokens[]) => {
    if (!used.length) {
      return;
    }
    locked(path, () => {
      const ledger = readFrom(path);
      if (!ledger.turns?.includes(turn)) {
        writeTo(path, counting(ledger, agent, turn, used, today()));
      }
    });
  };

  const tokens = () => Object.fromEntries(Object.entries(readFrom(path).tokens ?? {}).map(([agent, days]) => [agent, dailyOf(days)]));

  return { add, totals, count, tokens };
}

export function tally(store: Pick<CostStore, 'count'> | undefined, agent: string, elsewhere: boolean, turn: TurnUsage): void {
  const program = programOf(agent, elsewhere);
  program && store?.count(agent, turn.id, counted(program, turn));
}
