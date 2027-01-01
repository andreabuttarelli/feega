import type { SupabaseClient } from '@supabase/supabase-js';

export const OWN_PLANS_OFF = '0';

const AGENT_LIST = /^[a-z]+(,[a-z]+)*$/;

const ALONE = 1;

export async function isAlone(db: SupabaseClient, orgId: string): Promise<boolean> {
  const { count, error } = await db.from('orgs_members').select('user_id', { count: 'exact', head: true }).eq('org_id', orgId);

  return !error && count === ALONE;
}

async function isPersonal(db: SupabaseClient, orgId: string, projectId: string): Promise<boolean> {
  const { data, error } = await db.from('team_projects').select('personal_of').eq('org_id', orgId).eq('id', projectId).maybeSingle();

  return !error && Boolean((data as { personal_of: string | null } | null)?.personal_of);
}

export type OwnPlans = (orgId: string, projectId: string) => Promise<string>;

export function ownPlansOf(db: SupabaseClient, setting: string | undefined): OwnPlans | null {
  if (!setting || !AGENT_LIST.test(setting)) {
    return null;
  }

  return async (orgId, projectId) => ((await isPersonal(db, orgId, projectId)) || (await isAlone(db, orgId)) ? setting : OWN_PLANS_OFF);
}
