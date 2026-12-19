import type { SupabaseClient } from '@supabase/supabase-js';
import { can, OrgAction, type OrgRole } from '$lib/org-roles';
import type { Db } from '$lib/server/db/client';
import { subscriptionStore } from '$lib/server/subscription/store';

export type OrgBilling = {
	orgId: string;
	/** Name Stripe shows the org on its own customer record — read once, at customer creation. */
	orgName: string;
	customerId: string | null;
	subscriptionId: string | null;
};

type OrgRow = {
	id: string;
	name: string;
	stripe_customer_id: string | null;
};

export async function orgBillingById(
	supabase: SupabaseClient,
	orgId: string
): Promise<OrgBilling | null> {
	const [{ data: orgData }, subscription] = await Promise.all([
		supabase.from('orgs').select('id, name, stripe_customer_id').eq('id', orgId).maybeSingle(),
		subscriptionStore(supabase as unknown as Db).ofOrg(orgId)
	]);
	const org = orgData as OrgRow | null;
	if (!org) return null;

	return {
		orgId: org.id,
		orgName: org.name,
		customerId: org.stripe_customer_id,
		subscriptionId: subscription?.id ?? null
	};
}

export async function mayBill(
	supabase: SupabaseClient,
	orgId: string,
	userId: string
): Promise<boolean> {
	const { data } = await supabase
		.from('orgs_members')
		.select('role')
		.eq('org_id', orgId)
		.eq('user_id', userId)
		.maybeSingle();
	const role = (data as { role?: OrgRole } | null)?.role;
	return !!role && can(role, OrgAction.Billing);
}
