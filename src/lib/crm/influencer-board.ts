import { valueScore } from './influencer-value';
import { CostStatus, isCommitted, isPriced, type Influencer, type Platform } from './influencers';

export type InfluencerFilters = { platform?: Platform; costStatus?: CostStatus };

export const BUDGET_EUR = 150;

const NO_COST = Number.POSITIVE_INFINITY;

const NO_SCORE = -1;

export const sortInfluencers = (rows: readonly Influencer[]) =>
  [...rows].sort(
    (a, b) => (valueScore(b) ?? NO_SCORE) - (valueScore(a) ?? NO_SCORE) || (b.fitScore ?? 0) - (a.fitScore ?? 0) || (a.costEur ?? NO_COST) - (b.costEur ?? NO_COST) || a.name.localeCompare(b.name)
  );

export const filterInfluencers = (rows: readonly Influencer[], filters: InfluencerFilters) =>
  rows.filter((row) => (!filters.platform || row.platform === filters.platform) && (!filters.costStatus || row.costStatus === filters.costStatus));

export function costLabel(row: Influencer) {
  if (row.costEur === null || !isPriced(row.costStatus)) {
    return '?';
  }

  return `${row.costStatus === CostStatus.Estimated ? '~' : ''}€${row.costEur}`;
}

export function budgetOf(rows: readonly Influencer[]) {
  const spent = rows.filter((row) => isCommitted(row.stage)).reduce((sum, row) => sum + (row.costEur ?? 0), 0);

  return { spent, limit: BUDGET_EUR, left: BUDGET_EUR - spent, over: spent > BUDGET_EUR };
}
