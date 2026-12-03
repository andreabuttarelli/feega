import { error } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CloudAccess } from '$lib/cloud/access';
import { can, OrgAction } from '$lib/org-roles';
import type { Db } from '$lib/server/db/client';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg } from '$lib/server/tenancy/context';
import { allows, CloudAction, planOf, runtimeOpen } from './plan';

export type CloudEntry = { access: CloudAccess; editors: number };

const NO_EDITORS = 0;
const NOT_FOUND = 404;

export async function cloudEntry(db: Db, user: { id: string; email?: string | null }, chosenOrgId: string | null): Promise<CloudEntry> {
  const membership = chooseOrg(await listMemberships(db, user.id), chosenOrgId);
  if (!runtimeOpen({ email: user.email, orgId: membership?.org.id ?? null })) {
    throw error(NOT_FOUND, 'Not found');
  }
  if (!membership) {
    return { access: CloudAccess.Open, editors: NO_EDITORS };
  }

  const plan = await planOf(db as unknown as SupabaseClient, membership.org.id);
  const viewing = !can(membership.role, OrgAction.Edit);
  const open = viewing || allows(plan, CloudAction.UseCloud, membership.role);

  return { access: open ? CloudAccess.Open : CloudAccess.SeatsRequired, editors: plan.editors };
}
