import type { Api } from '../transport/relay';

export enum ManagedOn {
  Web = 'web',
  Store = 'store'
}

export type CreditCosts = { machineHourCredits: number; smallEditCredits: number; trialCredits: number; planCredits: Record<string, number> };

export type CreditPlan = { orgId: string; canBuy: boolean; managedOn: ManagedOn | null; costs?: CreditCosts };

export const hoursOf = (credits: number, costs: CreditCosts): number => Math.floor(credits / costs.machineHourCredits);

export const costLine = (costs: CreditCosts): string => `A running Cloud app uses ${costs.machineHourCredits} credits an hour. A small edit uses about ${costs.smallEditCredits}.`;

export enum PlanFetch {
  Ok = 'ok',
  Missing = 'missing',
  Failed = 'failed'
}

export type PlanReply = { kind: PlanFetch.Ok; plan: CreditPlan } | { kind: PlanFetch.Missing | PlanFetch.Failed };

const NOT_FOUND = 404;

export async function fetchCreditPlan(api: Api, orgId: string): Promise<PlanReply> {
  try {
    const reply = await api.send(`${api.base}/api/v1/billing/credit-plan?org=${encodeURIComponent(orgId)}`, { method: 'GET', headers: { authorization: `Bearer ${api.token}` } });
    if (reply.status === NOT_FOUND) {
      return { kind: PlanFetch.Missing };
    }

    if (!reply.ok) {
      return { kind: PlanFetch.Failed };
    }

    return { kind: PlanFetch.Ok, plan: (await reply.json()).data as CreditPlan };
  } catch {
    return { kind: PlanFetch.Failed };
  }
}
