import { JOURNEYS, Need } from './journeys';
import { migrated } from './stack';
import { Verdict, tableOf, type Result } from './table';

const COST_CAP_USD = 1.5;

const AVAILABLE: Record<Need, () => boolean> = {
  [Need.Database]: migrated,
  [Need.WebApp]: () => false,
  [Need.Tunnel]: () => false,
  [Need.Relay]: () => false,
  [Need.Machines]: () => false,
  [Need.Repo]: () => false,
  [Need.Browsers]: () => false,
  [Need.Phone]: () => false
};

const missingOf = (needs: Need[]): Need[] => needs.filter((need) => !AVAILABLE[need]());

const results: Result[] = JOURNEYS.map((journey) => {
  const missing = missingOf(journey.needs);

  return { id: journey.id, name: journey.name, verdict: Verdict.NotRun, ms: 0, shot: null, note: missing.length ? `needs ${missing[0]}` : 'no steps written yet' };
});

console.log(tableOf(results, 0, COST_CAP_USD));

process.exit(results.every((result) => result.verdict === Verdict.Pass) ? 0 : 1);
