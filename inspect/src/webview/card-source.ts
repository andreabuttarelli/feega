import { pageUrlOf } from './app-address';
import { isExternal } from './external-pages';
import { Context, urlIn } from './flow-context';
import { Gate, type Gates } from './flow-gates';
import { NOT_FOUND_ROUTE } from './page-states';
import type { CardPlan } from './state-card';

export type Facts = { base: string; gates: Gates; session: boolean; speak?: (path: string) => string };

type Card = { route: string; target: string | null; variant: boolean };

const hasLogin = (gates: Gates) => Object.values(gates).includes(Gate.Protected);

export function cardContext(route: string, plan: CardPlan | null, { gates }: Facts): Context {
  if (isExternal(route)) {
    return Context.Open;
  }
  if (plan?.context) {
    return plan.context;
  }
  if (!hasLogin(gates)) {
    return Context.Open;
  }

  return gates[route] === Gate.Protected ? Context.SignedIn : Context.SignedOut;
}

export const needsSignIn = (route: string, plan: CardPlan | null, facts: Facts): boolean => cardContext(route, plan, facts) === Context.SignedIn && !facts.session;

export function cardSrc(card: Card, plan: CardPlan | null, facts: Facts): string | null {
  if (card.target === null || (card.variant && plan === null) || needsSignIn(card.route, plan, facts)) {
    return null;
  }
  const target = plan?.visit ? NOT_FOUND_ROUTE : card.target;

  const spoken = facts.speak && !isExternal(target) ? facts.speak(target) : target;

  return urlIn(pageUrlOf(spoken, facts.base), cardContext(card.route, plan, facts));
}
