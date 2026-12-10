import type { SupabaseClient } from '@supabase/supabase-js';
import { CloudAccess } from '$lib/cloud/access';
import { can, OrgAction, OrgRoleName } from '$lib/org-roles';
import type { Db } from '$lib/server/db/client';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg } from '$lib/server/tenancy/context';
import { allows, CloudAction, planOf, PLAN_RULES, Who, type Plan } from './plan';

export type TeamBanner = { editors: number };
export type CloudEntry = { access: CloudAccess; editors: number; teamBanner: TeamBanner | null };

const NO_EDITORS = 0;

function bannerOf(plan: Plan, role: string): TeamBanner | null {
  const lockedToOwner = PLAN_RULES[plan.state][CloudAction.UseCloud] === Who.Owner;

  return lockedToOwner && role === OrgRoleName.Owner ? { editors: plan.editors } : null;
}

export async function cloudEntry(db: Db, userId: string, chosenOrgId: string | null): Promise<CloudEntry> {
  const membership = chooseOrg(await listMemberships(db, userId), chosenOrgId);
  if (!membership) {
    return { access: CloudAccess.Open, editors: NO_EDITORS, teamBanner: null };
  }

  const plan = await planOf(db as unknown as SupabaseClient, membership.org.id);
  const viewing = !can(membership.role, OrgAction.Edit);
  const open = viewing || allows(plan, CloudAction.UseCloud, membership.role);

  return { access: open ? CloudAccess.Open : CloudAccess.SeatsRequired, editors: plan.editors, teamBanner: bannerOf(plan, membership.role) };
}

export async function clientPreviewAllowed(db: Db, userId: string, chosenOrgId: string | null): Promise<boolean> {
  const membership = chooseOrg(await listMemberships(db, userId), chosenOrgId);
  if (!membership) {
    return false;
  }

  return allows(await planOf(db as unknown as SupabaseClient, membership.org.id), CloudAction.ClientPreview, membership.role);
}
