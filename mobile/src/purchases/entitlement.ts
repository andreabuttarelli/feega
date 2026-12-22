import type { Api } from '../transport/relay';

export type Entitlement = { orgId: string; pro: boolean; source: 'web' | 'store' | null; canBuy: boolean };

export async function fetchEntitlement(api: Api, orgId: string): Promise<Entitlement | null> {
  try {
    const reply = await api.send(`${api.base}/api/v1/billing/entitlement?org=${encodeURIComponent(orgId)}`, { method: 'GET', headers: { authorization: `Bearer ${api.token}` } });
    if (!reply.ok) {
      return null;
    }

    return (await reply.json()).data as Entitlement;
  } catch {
    return null;
  }
}
