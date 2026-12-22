import type { Api } from '../transport/relay';

export enum ManagedOn {
  Web = 'web',
  Store = 'store'
}

export type CreditPlan = { orgId: string; canBuy: boolean; managedOn: ManagedOn | null };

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
