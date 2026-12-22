import { PRO_CREDITS_PER_EDITOR } from '$lib/pro-credits';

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
  if (input.editors <= 0) {
    return null;
  }

  const periodEndMs = Math.min(input.subscriptionEndsAt?.getTime() ?? Infinity, input.nowMs + MAX_GRANT_MS);

  return { credits: input.editors * PRO_CREDITS_PER_EDITOR, key: `${PRO_KEY_PREFIX}${input.invoiceId}`, periodKey: periodKeyOf(input), periodEnd: new Date(periodEndMs) };
}

export async function grantProCredits(grant: MonthlyGrant, input: Input): Promise<boolean> {
  const proGrant = proGrantOf(input);

  return proGrant ? grant(input.orgId, proGrant.credits, proGrant.key, proGrant.periodEnd, proGrant.periodKey) : false;
}
