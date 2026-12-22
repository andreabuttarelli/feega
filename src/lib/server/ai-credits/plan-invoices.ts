import { PLAN_CREDITS_PER_UNIT, type CreditCurrency } from '$lib/credit-ladder';
import { creditsOf, type CreditPlan } from '$lib/credit-plans';
import type { PlanLedger } from './plan-ledger';

const CENTS_PER_UNIT = 100;

export enum InvoiceReason {
  Create = 'subscription_create',
  Cycle = 'subscription_cycle',
  Update = 'subscription_update',
  Other = 'other'
}

export type PlanInvoice = {
  id: string;
  orgId: string;
  plan: CreditPlan;
  currency: CreditCurrency;
  reason: InvoiceReason;
  paid: boolean;
  amountPaid: number;
  totalExcludingTax: number;
  prorationNet: number;
  periodEnd: Date;
};

export type PlanGrant = { orgId: string; invoiceId: string; credits: number; periodEnd: Date };

export type Refund = { refunded: number; paid: number };

export type CheckoutInvoice = { orgId: string; invoice: PlanInvoice | null };

export type PlanInvoiceSource = {
  recent: (subscriptionId: string) => Promise<PlanInvoice[]>;
  refund: (invoiceId: string) => Promise<Refund>;
  ofCheckout: (sessionId: string) => Promise<CheckoutInvoice | null>;
};

type Granter = Pick<PlanLedger, 'grantMonthly' | 'revokeMonthly'>;

const GRANTING: Record<InvoiceReason, (invoice: PlanInvoice) => number> = {
  [InvoiceReason.Create]: (invoice) => creditsOf(invoice.plan, invoice.currency),
  [InvoiceReason.Cycle]: (invoice) => creditsOf(invoice.plan, invoice.currency),
  [InvoiceReason.Update]: (invoice) => Math.round(Math.max(0, Math.min(invoice.prorationNet, invoice.totalExcludingTax)) * PLAN_CREDITS_PER_UNIT[invoice.currency] / CENTS_PER_UNIT),
  [InvoiceReason.Other]: () => 0
};

export function grantOf(invoice: PlanInvoice): PlanGrant | null {
  if (!invoice.paid || invoice.amountPaid <= 0) {
    return null;
  }

  const credits = GRANTING[invoice.reason](invoice);

  return credits > 0 ? { orgId: invoice.orgId, invoiceId: invoice.id, credits, periodEnd: invoice.periodEnd } : null;
}

export async function grantInvoice(ledger: Pick<PlanLedger, 'grantMonthly'>, invoice: PlanInvoice): Promise<boolean> {
  const grant = grantOf(invoice);

  return grant ? ledger.grantMonthly(grant.orgId, grant.credits, grant.invoiceId, grant.periodEnd) : false;
}

export type Settled = { checked: number; granted: number; revoked: number };

export async function settleInvoices(source: PlanInvoiceSource, ledger: Granter, subscriptionIds: readonly string[], now: Date): Promise<Settled> {
  const settled: Settled = { checked: 0, granted: 0, revoked: 0 };

  for (const subscriptionId of subscriptionIds) {
    for (const invoice of await source.recent(subscriptionId)) {
      settled.checked++;
      settled.granted += Number(await grantInvoice(ledger, invoice));
      settled.revoked += await takeBackRefund(source, ledger, invoice, now);
    }
  }

  return settled;
}

async function takeBackRefund(source: PlanInvoiceSource, ledger: Granter, invoice: PlanInvoice, now: Date): Promise<number> {
  if (!invoice.paid || invoice.periodEnd <= now) {
    return 0;
  }

  const { refunded, paid } = await source.refund(invoice.id);

  return refunded > 0 ? ledger.revokeMonthly(invoice.id, refunded, paid) : 0;
}

export async function verifyPlanCheckout(source: PlanInvoiceSource, ledger: Pick<PlanLedger, 'grantMonthly'>, { sessionId, orgId }: { sessionId: string; orgId: string }): Promise<boolean> {
  const checkout = await source.ofCheckout(sessionId);
  if (!checkout || checkout.orgId !== orgId || !checkout.invoice?.paid) {
    return false;
  }

  await grantInvoice(ledger, checkout.invoice);

  return true;
}
