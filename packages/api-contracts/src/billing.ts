import { z } from 'zod';
import type { OrgEndpoint, EndpointFailure } from './index';

const LinkSchema = z
  .string()
  .describe('One-time Stripe URL. Give it to the account owner and keep no copy');

const PortalInputSchema = z.object({}).strict();

const PortalResultSchema = z.object({
  ok: z.literal(true),
  url: LinkSchema
});

const BILLING_FAILURES: readonly EndpointFailure[] = [
  { error: 'not_org_owner', status: 403 },
  { error: 'no_customer', status: 409 },
  { error: 'no_org_billing', status: 500 },
  { error: 'stripe_unavailable', status: 502 },
  { error: 'purchases_not_ready', status: 409 }
];

export type BillingPortalLinkResult = z.infer<typeof PortalResultSchema>;
export const BILLING_PORTAL_LINK = {
  tool: 'create_billing_portal_link',
  title: 'Billing portal link',
  description:
    'Mint a one-time link to this organization\'s Stripe billing portal and hand it to the account ' +
    'owner. On that page THEY can read invoices, change the card and CANCEL the ' +
    'subscription — you never open it and never act inside it. Treat the URL as a credential: ' +
    'whoever holds it reaches that customer\'s billing, so give it to the owner once, in the ' +
    'reply, and never store or repeat it. Only the organization owner can mint one. Free: it ' +
    'works precisely when credits are gone.',
  method: 'POST',
  path: '/org/billing/portal',
  input: PortalInputSchema,
  output: PortalResultSchema,
  failures: BILLING_FAILURES,
  destructive: false
} satisfies OrgEndpoint;

const OneTimeCheckoutInputSchema = z
  .object({
    credits: z
      .number()
      .positive()
      .describe('Credits to buy once. Paused: every amount is refused, credits come with the monthly plans')
  })
  .strict();

const OneTimeCheckoutResultSchema = z.object({
  ok: z.literal(true),
  url: LinkSchema,
  credits: z.number().describe('Credits this purchase grants. Never expires.')
});

export type OneTimeCheckoutLinkInput = z.infer<typeof OneTimeCheckoutInputSchema>;
export type OneTimeCheckoutLinkResult = z.infer<typeof OneTimeCheckoutResultSchema>;

export const ONE_TIME_CHECKOUT_LINK = {
  tool: 'create_one_time_checkout_link',
  title: 'One-time credit purchase link',
  description:
    'Paused: credits are sold only with the monthly credit plans, and this is refused with ' +
    'top_ups_paused. Send the account owner to the billing page to pick a plan.',
  method: 'POST',
  path: '/org/billing/checkout/one-time',
  input: OneTimeCheckoutInputSchema,
  output: OneTimeCheckoutResultSchema,
  failures: [
    { error: 'not_org_owner', status: 403 },
    { error: 'no_org_billing', status: 500 },
    { error: 'stripe_unavailable', status: 502 },
    { error: 'unknown_plan', status: 400 },
    { error: 'purchases_not_ready', status: 409 },
    { error: 'top_ups_paused', status: 409 }
  ],
  destructive: false
} satisfies OrgEndpoint;
