import { PRO_CREDITS_PER_EDITOR, PRO_TRY_CREDITS, proTryKey } from '$lib/pro-credits';

export { PRO_CREDITS_PER_EDITOR };

const PRO_KEY_PREFIX = 'pro:';
const MAX_GRANT_MS = 31 * 24 * 60 * 60 * 1000;
const MONTH_CHARS = 7;

type Input = { orgId: string; invoiceId: string; editors: number; nowMs: number; subscriptionEndsAt: Date | null };

export type ProGrant = { credits: number; key: string; periodKey: string; periodEnd: Date };

export type MonthlyGrant = (orgId: string, credits: number, key: string, periodEnd: Date, periodKey?: string) => Promise<boolean>;

const periodKeyOf = ({ orgId, nowMs, subscriptionEndsAt }: Input): string =>
  `${PRO_KEY_PREFIX}${orgId}:${subscriptionEndsAt ? subscriptionEndsAt.getTime() : new Date(nowMs).toISOString().slice(0, MONTH_CHARS)}`;

export function proGrantOf(input: Input): ProGrant | null {
  if (input.editors <= 0 || PRO_CREDITS_PER_EDITOR <= 0) {
    return null;
  }

  const periodEndMs = Math.min(input.subscriptionEndsAt?.getTime() ?? Infinity, input.nowMs + MAX_GRANT_MS);

  return { credits: input.editors * PRO_CREDITS_PER_EDITOR, key: `${PRO_KEY_PREFIX}${input.invoiceId}`, periodKey: periodKeyOf(input), periodEnd: new Date(periodEndMs) };
}

export async function grantProCredits(grant: MonthlyGrant, input: Input): Promise<boolean> {
  const proGrant = proGrantOf(input);

  return proGrant ? grant(input.orgId, proGrant.credits, proGrant.key, proGrant.periodEnd, proGrant.periodKey) : false;
}

type YearInput = { orgId: string; editors: number; periodEnd: Date; nowMs: number };

const MONTHS_PER_YEAR = 12;

function monthsInto(periodEnd: Date, nowMs: number): number {
  const start = new Date(periodEnd);
  start.setUTCFullYear(start.getUTCFullYear() - 1);
  const now = new Date(nowMs);
  const months = (now.getUTCFullYear() - start.getUTCFullYear()) * MONTHS_PER_YEAR + now.getUTCMonth() - start.getUTCMonth();
  const reached = new Date(start);
  reached.setUTCMonth(start.getUTCMonth() + months);

  return reached.getTime() > nowMs ? months - 1 : months;
}

export function monthOfYearGrantOf({ orgId, editors, periodEnd, nowMs }: YearInput): ProGrant | null {
  if (editors <= 0 || PRO_CREDITS_PER_EDITOR <= 0 || nowMs >= periodEnd.getTime()) {
    return null;
  }

  const month = monthsInto(periodEnd, nowMs);
  const opens = new Date(periodEnd);
  opens.setUTCFullYear(opens.getUTCFullYear() - 1);
  opens.setUTCMonth(opens.getUTCMonth() + month + 1);
  const periodKey = `${PRO_KEY_PREFIX}${orgId}:${periodEnd.getTime()}:m${month}`;

  return { credits: editors * PRO_CREDITS_PER_EDITOR, key: `${periodKey}:e${editors}`, periodKey, periodEnd: new Date(Math.min(opens.getTime(), periodEnd.getTime())) };
}

export async function grantYearMonth(grant: MonthlyGrant, input: YearInput): Promise<boolean> {
  const proGrant = monthOfYearGrantOf(input);

  return proGrant ? grant(input.orgId, proGrant.credits, proGrant.key, proGrant.periodEnd, proGrant.periodKey) : false;
}

const PRO_TRY_VALID_MS = 365 * 24 * 60 * 60 * 1000;
const SAVED = 'saved';

type TryRpc = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

export async function grantProTry(db: TryRpc, orgId: string, nowMs: number): Promise<boolean> {
  const { data, error } = await db.rpc('grant_store_trial_credits', { _org_id: orgId, _credits: PRO_TRY_CREDITS, _transaction_id: proTryKey(orgId), _period_end: new Date(nowMs + PRO_TRY_VALID_MS).toISOString() });
  if (error) {
    throw new Error(`pro try hours ungrantable for ${orgId}: ${error.message}`);
  }

  return data === SAVED;
}
