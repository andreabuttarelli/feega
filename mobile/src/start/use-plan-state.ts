import { useApp } from '../app-state';
import { useBilling } from '../purchases/billing';
import { planStateOf, type PlanState } from '../state/plan-state';

export function usePlanState(): PlanState {
  const { session, account } = useApp();
  const { view, plan } = useBilling();

  return planStateOf({ signedIn: Boolean(session), account, plan, view });
}
