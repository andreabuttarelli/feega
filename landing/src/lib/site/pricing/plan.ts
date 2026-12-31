import { ADD_ON_PLANS, creditsOf } from '../../../../../src/lib/credit-plans';
import { CreditCurrency } from '../../../../../src/lib/credit-ladder';
import { Currency } from '../../../../../packages/pricing/src/currency';
import { MachineSize, SHAPE_OF } from '../../../../../src/lib/machine-rates';
import { CLOUD_CHECKOUT_URL } from '../links';
import { formatMoney } from '../../../../../packages/pricing/src/prices';

const ALL_DAY = 24;

const CLOUD_NAMES: Record<number, string> = { 20: 'Starter', 50: 'Plus', 100: 'Max' };

const COMPUTER_NAMES: Record<MachineSize, string> = {
  [MachineSize.TwoCpuFourGb]: 'Standard',
  [MachineSize.FourCpuEightGb]: 'Large',
  [MachineSize.FourCpuSixteenGb]: 'XL'
};

const computerLine = (size: MachineSize) => `${COMPUTER_NAMES[size]} cloud computer: ${SHAPE_OF[size].cpu}\u00a0CPUs, ${SHAPE_OF[size].memory}\u00a0GB`;

export type CloudCard = { name: string; price: string; href: string; lines: readonly string[] };

const CREDIT_CURRENCY: Record<Currency, CreditCurrency> = { [Currency.Eur]: CreditCurrency.Eur, [Currency.Usd]: CreditCurrency.Usd };

const SHARING_LINE = 'Live links, comments and roles, with unlimited seats';

export const cloudCards = (currency: Currency): readonly CloudCard[] =>
  ADD_ON_PLANS.map((plan) => ({
    name: CLOUD_NAMES[plan.price],
    price: formatMoney(plan.price, currency),
    href: `${CLOUD_CHECKOUT_URL}/${plan.id}?currency=${currency}`,
    lines: [
      `${creditsOf(plan, CREDIT_CURRENCY[currency]).toLocaleString('en-US')} credits a month, for AI and the cloud`,
      SHARING_LINE,
      `Up to ${plan.entitlement.people} collaborators at once on the same project`,
      computerLine(plan.entitlement.size),
      `${plan.entitlement.machines} cloud projects running at once`,
      plan.entitlement.hoursPerDay === ALL_DAY ? 'No daily hour limit' : `Up to ${plan.entitlement.hoursPerDay} hours a day in the cloud`
    ]
  }));

export const FREE_ROW = 'On your computer, with your own AI agent. Open source, Apache-2.0.';

export { cloudFrom, cloudFromAny } from '../../../../../src/lib/cloud-from';

export const freeAnswer = (from: string): string =>
  `Yes. The editor is free on your computer: the VS Code extension, npx feega and the desktop app, with your own AI agent. Feega Cloud, from ${from} a month, adds AI credits, projects that run in the cloud, live links and real-time collaboration for your whole team. One price, unlimited seats.`;
