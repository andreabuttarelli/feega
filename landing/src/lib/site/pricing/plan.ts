import { ADD_ON_PLANS } from '../../../../../src/lib/credit-plans';
import { Currency } from '../../../../../packages/pricing/src/currency';
import { MachineSize } from '../../../../../src/lib/machine-rates';
import { CLOUD_CHECKOUT_URL } from '../links';
import { formatMoney } from '../../../../../packages/pricing/src/prices';

const ALL_DAY = 24;

const CLOUD_NAMES: Record<number, string> = { 20: 'Starter', 50: 'Plus', 100: 'Max' };

const COMPUTER_NAMES: Record<MachineSize, string> = {
  [MachineSize.TwoCpuFourGb]: 'Standard',
  [MachineSize.FourCpuEightGb]: 'Large',
  [MachineSize.FourCpuSixteenGb]: 'XL'
};

const usageLine = (times: number) => (times === 1 ? 'AI usage included' : `${times}x AI usage`);

export type CloudCard = { name: string; price: string; href: string; lines: readonly string[] };

const SHARING_LINE = 'Live links, comments and roles, with unlimited seats';

export const cloudCards = (currency: Currency): readonly CloudCard[] =>
  ADD_ON_PLANS.map((plan) => ({
    name: CLOUD_NAMES[plan.price],
    price: formatMoney(plan.price, currency),
    href: `${CLOUD_CHECKOUT_URL}/${plan.id}?currency=${currency}`,
    lines: [
      usageLine(plan.credits / ADD_ON_PLANS[0].credits),
      SHARING_LINE,
      `Up to ${plan.entitlement.people} collaborators at once on the same project`,
      `${COMPUTER_NAMES[plan.entitlement.size]} computer`,
      `${plan.entitlement.machines} cloud projects running at once`,
      plan.entitlement.hoursPerDay === ALL_DAY ? 'No daily hour limit' : `Up to ${plan.entitlement.hoursPerDay} hours a day in the cloud`
    ]
  }));

export const FREE_ROW = 'On your computer, with your own AI agent. Open source, Apache-2.0.';

export { cloudFrom, cloudFromAny } from '../../../../../src/lib/cloud-from';

export const freeAnswer = (from: string): string =>
  `Yes. The editor is free on your computer: the VS Code extension, npx feega and the desktop app, with your own AI agent. Feega Cloud, from ${from} a month, adds AI credits, projects that run in the cloud, live links and real-time collaboration for your whole team. One price, unlimited seats.`;
