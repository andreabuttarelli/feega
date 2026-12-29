import { OrgAction, can, type OrgRole } from '$lib/org-roles';
import { MACHINE_HOUR_CREDITS } from '$lib/machine-rates';
import { PlanState } from '../cloud/plan';
import { IDLE_WINDOW_MS } from '../cloud-sandbox/limits';
export const SWITCH_VAR = 'FEEGA_PROACTIVE';

const ON = 'on';

export const switchedOn = (env: Record<string, string | undefined>): boolean => env[SWITCH_VAR] === ON;

const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export const RULES = {
  checkEveryMs: 3 * HOUR_MS,
  bundleMs: 2 * MINUTE_MS,
  activeFromHour: 8,
  activeToHour: 20,
  runsPerProjectDay: 3,
  runsPerTeamDay: 10,
  looksPerProjectDay: 20,
  looksPerTeamDay: 60,
  creditsPerProjectMonth: 300,
  creditsPerTeamMonth: 1000,
  aiCreditsPerRun: 50,
  readAnswerChars: 50_000,
  silentAppsEveryMs: 7 * DAY_MS,
  lookCredits: 1,
  tokensPerRun: 100_000,
  tokensPerProjectDay: 300_000,
  tokensPerTeamDay: 1_000_000,
  leaseMs: 6 * MINUTE_MS,
  minutesPerProjectDay: 45,
  minutesPerTeamDay: 120,
  minutesPerRun: 15,
  startGapMs: 30 * MINUTE_MS,
  emptyInARow: 3,
  claimWithinMs: 15 * MINUTE_MS,
  runsWithinMs: 20 * MINUTE_MS,
  attempts: 3,
  keptMs: 7 * DAY_MS,
  agentsPerEvent: 2,
  eventsPerLook: 20,
  triggersPerApp: 5,
  lineChars: 160
} as const;

export const MILLI = 1000;
const MINUTES_PER_HOUR = 60;

export const machineCredits = (minutes: number): number => Math.ceil((MACHINE_HOUR_CREDITS * minutes) / MINUTES_PER_HOUR);

export const billedMinutesPerRun = RULES.minutesPerRun + IDLE_WINDOW_MS / MINUTE_MS;

export const runCredits = RULES.aiCreditsPerRun + machineCredits(billedMinutesPerRun);

export function monthStart(now: number): number {
  const day = new Date(now);

  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1);
}

export const DAILY_RUN_CHOICES: readonly number[] = [1, 3, 6];

export type Standing = { role: OrgRole | null; state: PlanState; onCloudPlan: boolean; outOfCredits: boolean; balance: number };

const PAID_STATES: ReadonlySet<PlanState> = new Set([PlanState.TeamPaid, PlanState.Bypass]);

export enum Wake {
  Yes = 'yes',
  Unpaid = 'unpaid',
  No = 'no'
}

export function wakeOf({ role, state, onCloudPlan, outOfCredits, balance }: Standing, runCredits: number): Wake {
  if (role === null || !can(role, OrgAction.Billing)) {
    return Wake.No;
  }

  return PAID_STATES.has(state) && onCloudPlan && !outOfCredits && balance >= runCredits ? Wake.Yes : Wake.Unpaid;
}
