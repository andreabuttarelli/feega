import { Framework } from '@feega/dev-run/run-plan';
import { elapsedOf } from './install-report';

const DEFAULT_MS = 120_000;
export const STILL_STARTING_EVERY_MS = 15_000;

const BUDGET_MS: Partial<Record<Framework, number>> = {
  [Framework.Angular]: 300_000,
  [Framework.Gatsby]: 240_000,
  [Framework.Next]: 180_000,
  [Framework.Nuxt]: 180_000
};

export const readyBudgetMs = (framework: Framework): number => BUDGET_MS[framework] ?? DEFAULT_MS;

export const stillStartingLine = (elapsedMs: number): string => `Still starting… ${elapsedOf(elapsedMs)}`;
