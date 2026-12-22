import type { Api } from '../transport/relay';

export enum ManagedOn {
  Web = 'web',
  Store = 'store'
}

export type CreditCosts = { machineHourCredits: number; smallEditCredits: number; trialCredits: number; planCredits: Record<string, number> };

export type CreditPlan = { orgId: string; canBuy: boolean; managedOn: ManagedOn | null; costs?: CreditCosts };

export const hoursOf = (credits: number, costs: CreditCosts): number => Math.round(credits / costs.machineHourCredits);

export const costLine = (costs: CreditCosts): string => `A running machine uses ${costs.machineHourCredits} credits an hour. A small edit uses about ${costs.smallEditCredits}.`;

export async function fetchCreditPlan(api: Api, orgId: string): Promise<CreditPlan | null> {
  try {
    const reply = await api.send(`${api.base}/api/v1/billing/credit-plan?org=${encodeURIComponent(orgId)}`, { method: 'GET', headers: { authorization: `Bearer ${api.token}` } });
    if (!reply.ok) {
      return null;
    }

    return (await reply.json()).data as CreditPlan;
  } catch {
    return null;
  }
}
