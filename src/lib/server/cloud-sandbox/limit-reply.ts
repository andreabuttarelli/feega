import type { SupabaseClient } from '@supabase/supabase-js';
import type { LimitPayload } from '../../../../packages/cloud-limit/src';
import { can, OrgAction, OrgRoleName, type OrgRole } from '$lib/org-roles';
import { Denial, type Allowance } from './abuse';
import { CapHit } from './caps';
import { limitPayloadOf, type Recap, type Viewer } from './limit-recap';
import type { Opened } from './service';
import type { TierStep } from '$lib/server/cloud/plan';

type Input = { db: SupabaseClient; opened: Opened; orgId: string; userId: string; current: Allowance; ladder: readonly TierStep[] };

const NO_RECAP: Recap = { usedMs: 0, allowedMs: 0, top: [], running: [], allowedMachines: 0 };

const CAP_OF: Record<string, CapHit> = { cap_daily: CapHit.Daily, cap_monthly: CapHit.Monthly };

const BILLERS: readonly OrgRole[] = [OrgRoleName.Owner, OrgRoleName.Admin].filter((role) => can(role, OrgAction.Billing));

async function viewerOf(db: SupabaseClient, orgId: string, userId: string): Promise<Viewer> {
  const { data } = await db.from('orgs_members').select('user_id, role').eq('org_id', orgId);
  const members = (data ?? []) as { user_id: string; role: OrgRole }[];
  const billers = members.filter((member) => BILLERS.includes(member.role));
  const names = await db.from('profiles').select('id, name').in('id', billers.map((member) => member.user_id));
  const nameOf = new Map(((names.data ?? []) as { id: string; name: string | null }[]).map((row) => [row.id, row.name]));

  return { canBuy: billers.some((member) => member.user_id === userId), askNames: billers.map((member) => nameOf.get(member.user_id)).filter((name): name is string => Boolean(name)) };
}

async function namesOf(db: SupabaseClient, recap: Recap): Promise<Record<string, string>> {
  const ids = [...new Set([...recap.top.map((one) => one.projectId), ...recap.running])];
  if (!ids.length) {
    return {};
  }

  const { data } = await db.from('team_projects').select('id, name').in('id', ids);

  return Object.fromEntries(((data ?? []) as { id: string; name: string }[]).map((row) => [row.id, row.name]));
}

export async function limitReplyOf({ db, opened, orgId, userId, current, ladder }: Input): Promise<LimitPayload | null> {
  if (opened.outcome !== 'refused') {
    return null;
  }

  const why = CAP_OF[opened.why] ?? (opened.why as Denial);
  const recap = opened.recap ?? NO_RECAP;

  return limitPayloadOf({ why, recap, retryAtMs: opened.retryAtMs ?? null, current, ladder, names: await namesOf(db, recap), viewer: await viewerOf(db, orgId, userId) });
}
