import { can, OrgAction } from '$lib/org-roles';
import { allowanceUsd } from './allowance';
import { LimitReset, type EntitlementReader, type KeyStore, type KeyUsage, type OpenRouterKeys, type RoleReader } from './ports';

export enum KeyRefusal {
  NotMember = 'not_member',
  NotEditor = 'not_editor',
  NotEntitled = 'not_entitled'
}

export type OrgAiKeyDeps = {
  roles: RoleReader;
  entitlement: EntitlementReader;
  store: KeyStore;
  keys: OpenRouterKeys;
};

export type OrgAiKey = { ok: true; key: string; hash: string; limit: number | null; remaining: number | null; usage: number } | { ok: false; refusal: KeyRefusal };

const refuse = (refusal: KeyRefusal): OrgAiKey => ({ ok: false, refusal });

const granted = (key: string, usage: KeyUsage): OrgAiKey => ({ ok: true, key, hash: usage.hash, limit: usage.limit, remaining: usage.remaining, usage: usage.usage });

export async function orgAiKey(deps: OrgAiKeyDeps, orgId: string, userId: string): Promise<OrgAiKey> {
  const role = await deps.roles.roleOf(orgId, userId);
  if (!role) {
    return refuse(KeyRefusal.NotMember);
  }
  if (!can(role, OrgAction.Edit)) {
    return refuse(KeyRefusal.NotEditor);
  }

  const entitlement = await deps.entitlement.of(orgId);
  if (!entitlement) {
    return refuse(KeyRefusal.NotEntitled);
  }

  const stored = await deps.store.find(orgId);
  if (stored) {
    const live = await deps.keys.read(stored.hash);

    return granted(stored.key, live.disabled ? await deps.keys.update(stored.hash, { disabled: false }) : live);
  }

  const created = await deps.keys.create({ name: `feega-org-${orgId}`, limit: allowanceUsd(entitlement.seats), limitReset: LimitReset.Monthly });
  await deps.store.save(orgId, { hash: created.hash, key: created.key });

  return granted(created.key, created);
}
