import { CostStatus, InfluencerStage, type Influencer } from './influencers';
import { expectedOf, reachEstimate } from './influencer-value';

export enum Pin {
  In = 'in',
  Out = 'out'
}

export type SimulationOptions = { budget: number; includeEstimated: boolean; pins: Record<string, Pin> };

type Range = { low: number; mid: number; high: number };
type Placement = { id: string; name: string; platform: Influencer['platform']; costEur: number; reach: number; clicks: number; signups: Range; pinned: Pin | null };

export const DEFAULT_BUDGET_EUR = 150;
export const MAX_BUDGET_EUR = 100_000;

const SIGNUP_EPSILON = 1e-9;

const usable = (row: Influencer, includeEstimated: boolean) =>
  row.costEur !== null && row.stage !== InfluencerStage.Declined && (row.costStatus === CostStatus.Public || (includeEstimated && row.costStatus === CostStatus.Estimated));

const placementOf = (row: Influencer, pins: Record<string, Pin>): Placement => {
  const reach = reachEstimate(row) ?? 0;
  const { clicks, signups } = expectedOf(reach, row.platform);

  return { id: row.id, name: row.name, platform: row.platform, costEur: row.costEur as number, reach, clicks, signups, pinned: pins[row.id] ?? null };
};

const byCostThenName = (a: Placement, b: Placement) => a.costEur - b.costEur || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

function bestWithin(items: readonly Placement[], budget: number): Placement[] {
  const capacity = Math.max(0, Math.floor(budget));
  const weights = items.map((item) => Math.ceil(item.costEur));
  const value = Array.from({ length: items.length + 1 }, () => new Array<number>(capacity + 1).fill(0));
  const spent = Array.from({ length: items.length + 1 }, () => new Array<number>(capacity + 1).fill(0));
  const taken = Array.from({ length: items.length + 1 }, () => new Array<boolean>(capacity + 1).fill(false));

  items.forEach((item, index) => {
    for (let room = 0; room <= capacity; room++) {
      value[index + 1][room] = value[index][room];
      spent[index + 1][room] = spent[index][room];
      if (weights[index] > room) {
        continue;
      }

      const withItem = value[index][room - weights[index]] + item.signups.mid;
      const costWith = spent[index][room - weights[index]] + item.costEur;
      const better = withItem > value[index][room] + SIGNUP_EPSILON || (Math.abs(withItem - value[index][room]) <= SIGNUP_EPSILON && costWith < spent[index][room]);
      if (better && item.signups.mid > 0) {
        value[index + 1][room] = withItem;
        spent[index + 1][room] = costWith;
        taken[index + 1][room] = true;
      }
    }
  });

  const chosen: Placement[] = [];
  let room = capacity;
  for (let index = items.length; index > 0; index--) {
    if (taken[index][room]) {
      chosen.push(items[index - 1]);
      room -= weights[index - 1];
    }
  }

  return chosen;
}

const sum = (rows: readonly Placement[], pick: (row: Placement) => number) => rows.reduce((total, row) => total + pick(row), 0);

export function simulate(rows: readonly Influencer[], options: SimulationOptions) {
  const candidates = rows.filter((row) => usable(row, options.includeEstimated)).map((row) => placementOf(row, options.pins)).sort(byCostThenName);
  const pinnedIn = candidates.filter((row) => row.pinned === Pin.In);
  const open = candidates.filter((row) => row.pinned === null);
  const room = options.budget - sum(pinnedIn, (row) => row.costEur);
  const chosen = [...pinnedIn, ...bestWithin(open, room)].sort(byCostThenName);
  const cost = sum(chosen, (row) => row.costEur);

  return {
    candidates,
    chosen,
    left: options.budget - cost,
    totals: {
      cost,
      reach: sum(chosen, (row) => row.reach),
      clicks: sum(chosen, (row) => row.clicks),
      signups: { low: sum(chosen, (row) => row.signups.low), mid: sum(chosen, (row) => row.signups.mid), high: sum(chosen, (row) => row.signups.high) }
    }
  };
}

export function parseSimulation(params: URLSearchParams): SimulationOptions {
  const budget = Number(params.get('budget')?.trim() || Number.NaN);
  const pins: Record<string, Pin> = {};
  params.getAll('in').forEach((id) => (pins[id] = Pin.In));
  params.getAll('out').forEach((id) => (pins[id] = Pin.Out));

  return {
    budget: Number.isFinite(budget) && budget >= 0 && budget <= MAX_BUDGET_EUR ? budget : DEFAULT_BUDGET_EUR,
    includeEstimated: params.get('estimated') === 'on',
    pins
  };
}
