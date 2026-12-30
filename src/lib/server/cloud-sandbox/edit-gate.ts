import type { SupabaseClient } from '@supabase/supabase-js';
import { Access, editorAccessOf } from '$lib/credits-view';
import { OrgRoleName, SEAT_ROLES } from '$lib/org-roles';
import type { Db } from '$lib/server/db/client';
import { cloudPlanActive } from '$lib/server/ai-credits/cloud-plan';
import { seatStatus } from '$lib/server/team/seat-billing';

const FORBIDDEN = 403;

export const REFUSAL_SENTENCE: Record<Exclude<Access, Access.Full>, string> = {
  [Access.ReadAndExport]: 'Payment for this team needs attention, so projects are read only and can still be exported. Update the payment method on the billing page.',
  [Access.ReadOnly]: 'This team has more editors than paid seats, so you can only read. Ask the owner to add seats.'
};

type Member = { user_id: string; role: string; created_at: string };

const ownersFirst = (a: Member, b: Member): number => Number(b.role === OrgRoleName.Owner) - Number(a.role === OrgRoleName.Owner) || a.created_at.localeCompare(b.created_at);

export async function refusalOf(supabase: SupabaseClient, orgId: string, userId: string): Promise<Response | null> {
  const access = await accessFor(supabase, orgId, userId);

  return access === Access.Full ? null : Response.json({ error: 'read_only', message: REFUSAL_SENTENCE[access] }, { status: FORBIDDEN });
}

export async function accessFor(supabase: SupabaseClient, orgId: string, userId: string): Promise<Access> {
  try {
    const status = await seatStatus(supabase as unknown as Db, orgId);
    const { data } = await supabase.from('orgs_members').select('user_id, role, created_at').eq('org_id', orgId).in('role', [...SEAT_ROLES]);
    const members = ((data ?? []) as Member[]).sort(ownersFirst);
    const index = members.findIndex((member) => member.user_id === userId);

    const access = editorAccessOf(
      { paymentFailed: status.pastDue || status.unpaid, planEnded: Boolean(status.endsAt) && !status.paid, editors: status.editors, seatsPaid: status.paid ? (status.seatsPaid ?? status.editors) : 0 },
      { rank: index + 1, isOwner: members[index]?.role === OrgRoleName.Owner }
    );

    return access !== Access.Full && (await cloudPlanActive(supabase as unknown as Db, orgId)) ? Access.Full : access;
  } catch (error) {
    console.error('[edit-gate] standing unreadable, letting the call through', orgId, error);

    return Access.Full;
  }
}
