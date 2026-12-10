import { excludesInternal, type InternalScope } from './internal-scope';
import { rpcArgs, type RetentionFilters } from './retention-filters';

export enum Granularity {
  Day = 'day',
  Week = 'week'
}

export const ACTIVATED_FILTERS: RetentionFilters = { unit: 'devices', population: 'all', entry: 'edit', return: 'edit', ci: 'exclude' };

export const ACTIVATED_DEFINITION = 'Devices whose first edit starts the cohort, active again with an edit in week N. CI, internal devices and bots excluded.';

export const ACTIVATED_WEEKS = [1, 2, 3, 4, 8, 12];

const DAILY_WEEKS = [1, 2, 3, 4];
const DAYS_PER_WEEK = 7;

export const weeksFor = (granularity: Granularity, daysOfHistory: number) =>
  granularity === Granularity.Day ? DAILY_WEEKS : ACTIVATED_WEEKS.filter((week) => DAILY_WEEKS.includes(week) || week * DAYS_PER_WEEK <= daysOfHistory);

const argsOf = (filters: RetentionFilters, scope: InternalScope, granularity: Granularity) => ({
  ...rpcArgs(filters),
  p_exclude_internal: excludesInternal(scope),
  p_granularity: granularity
});

export const activatedArgs = (scope: InternalScope) => argsOf(ACTIVATED_FILTERS, scope, Granularity.Week);

export const rawArgs = (filters: RetentionFilters, scope: InternalScope) => argsOf(filters, scope, Granularity.Day);
