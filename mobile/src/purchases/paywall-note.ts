import { PaywallView } from './paywall';

const NOTES: Partial<Record<PaywallView, string>> = {
  [PaywallView.ManagedOnWeb]: 'Your team’s credit plan is managed on the web.',
  [PaywallView.ManagedInStore]: 'Your team has Feega Cloud.',
  [PaywallView.OwnerOnly]: 'Only the team owner can buy a credit plan. Ask them.',
  [PaywallView.Hidden]: 'Feega Cloud isn’t available right now.',
  [PaywallView.NotOpen]: 'Feega Cloud isn’t open yet.',
  [PaywallView.Unreachable]: 'Can’t reach Feega.'
};

export const noteOf = (view: PaywallView, problem: string): string => problem || NOTES[view] || '';
