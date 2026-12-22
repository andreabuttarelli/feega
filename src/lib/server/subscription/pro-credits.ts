import { PRO_CREDITS_PER_EDITOR } from '$lib/pro-credits';

export { PRO_CREDITS_PER_EDITOR };

const PRO_KEY_PREFIX = 'pro:';
const PERIOD_MS = 31 * 24 * 60 * 60 * 1000;

type Input = { invoiceId: string; editors: number; nowMs: number };

export type ProGrant = { credits: number; key: string; periodEnd: Date };

export type MonthlyGrant = (orgId: string, credits: number, key: string, periodEnd: Date) => Promise<boolean>;

export function proGrantOf({ invoiceId, editors, nowMs }: Input): ProGrant | null {
  if (editors <= 0) {
    return null;
  }

  return { credits: editors * PRO_CREDITS_PER_EDITOR, key: `${PRO_KEY_PREFIX}${invoiceId}`, periodEnd: new Date(nowMs + PERIOD_MS) };
}

export async function grantProCredits(grant: MonthlyGrant, input: Input & { orgId: string }): Promise<boolean> {
  const proGrant = proGrantOf(input);

  return proGrant ? grant(input.orgId, proGrant.credits, proGrant.key, proGrant.periodEnd) : false;
}
