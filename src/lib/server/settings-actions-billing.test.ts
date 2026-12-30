import { beforeEach, describe, expect, it, vi } from 'vitest';

const orgBillingById = vi.fn();
const portalLink = vi.fn();
const ensureOrgCustomer = vi.fn();
const createOneTimeCreditCheckout = vi.fn();
const billingGrantsReady = vi.fn();

vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('$lib/server/org-billing', () => ({
	orgBillingById: (...args: unknown[]) => orgBillingById(...args),
	mayBill: async () => true
}));
vi.mock('$lib/server/billing-links', () => ({
	portalLink: (...args: unknown[]) => portalLink(...args)
}));
vi.mock('$lib/server/stripe', () => ({
	ensureOrgCustomer: (...args: unknown[]) => ensureOrgCustomer(...args),
	createOneTimeCreditCheckout: (...args: unknown[]) => createOneTimeCreditCheckout(...args)
}));
vi.mock('$lib/server/billing-readiness', () => ({
	billingGrantsReady: (...args: unknown[]) => billingGrantsReady(...args)
}));

const sale = vi.hoisted(() => ({ on: true }));
vi.mock('$lib/credit-ladder', async (original) => ({
	...(await original<typeof import('$lib/credit-ladder')>()),
	get TOP_UPS_ON() {
		return sale.on;
	}
}));

import { buyOneTime } from './settings-actions';

function ownerSupabase() {
	const memberships = [{ role: 'owner', orgs: { id: 'org-1', name: 'Acme', slug: 'acme' } }];
	const editors = [{ role: 'owner' }, { role: 'developer' }];
	const q = { select: () => q, eq: () => q, in: () => editorQuery, then: (resolve: (v: unknown) => void) => resolve({ data: memberships, error: null }) };
	const editorQuery = { then: (resolve: (v: unknown) => void) => resolve({ data: editors, error: null }) };
	return {
		auth: { getUser: async () => ({ data: { user: { id: 'user-1', email: 'ana@example.com' } } }) },
		from: () => q
	};
}

const ORG_BILLING_NO_SUBSCRIPTION = {
	orgId: 'org-1',
	orgName: 'Acme',
	customerId: 'cus_org',
	subscriptionId: null,
	brandCount: 1
};

const ORG_BILLING_WITH_SUBSCRIPTION = {
	orgId: 'org-1',
	orgName: 'Acme',
	customerId: 'cus_org',
	subscriptionId: 'sub_1',
	brandCount: 1
};

function formEvent(fields: Record<string, string> = {}) {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) {
		data.set(key, value);
	}
	return {
		request: { formData: async () => data },
		params: {},
		cookies: { get: () => undefined },
		url: new URL('https://feega.test/app/settings/billing'),
		locals: { supabase: ownerSupabase() }
	} as never;
}

beforeEach(() => {
	vi.clearAllMocks();
	billingGrantsReady.mockResolvedValue(true);
});

describe('buyOneTime — the three top-ups', () => {
	beforeEach(() => {
		sale.on = true;
	});

	it('refuses every purchase while top-ups are paused', async () => {
		sale.on = false;
		orgBillingById.mockResolvedValue(ORG_BILLING_WITH_SUBSCRIPTION);

		const result = await buyOneTime(formEvent({ credits: '1200' }));

		expect(result).toMatchObject({ status: 409 });
		expect(createOneTimeCreditCheckout).not.toHaveBeenCalled();
	});

	it('checks out €20 for 1,200 credits', async () => {
		orgBillingById.mockResolvedValue(ORG_BILLING_WITH_SUBSCRIPTION);
		ensureOrgCustomer.mockResolvedValue('cus_org');
		createOneTimeCreditCheckout.mockResolvedValue('https://checkout.stripe.com/c/pay/cs_test_pack');

		await expect(buyOneTime(formEvent({ credits: '1200' }))).rejects.toMatchObject({
			status: 303,
			location: 'https://checkout.stripe.com/c/pay/cs_test_pack'
		});
		expect(createOneTimeCreditCheckout).toHaveBeenCalledWith(expect.objectContaining({ orgId: 'org-1', price: 20, credits: 1200 }));
		expect(ensureOrgCustomer).toHaveBeenCalledWith(expect.anything(), 'ana@example.com');
	});

	it('refuses an amount that is not a top-up, such as an old ladder step', async () => {
		orgBillingById.mockResolvedValue(ORG_BILLING_WITH_SUBSCRIPTION);

		const result = await buyOneTime(formEvent({ credits: '16' }));
		expect(result).toMatchObject({ status: 400, data: { billingError: 'Unknown top-up' } });
		expect(createOneTimeCreditCheckout).not.toHaveBeenCalled();
	});
});
