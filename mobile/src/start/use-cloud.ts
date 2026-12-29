import { router } from 'expo-router';
import { useApp } from '../app-state';
import { PlanState } from '../state/plan-state';
import { CloudStep } from './cloud-step';
import { usePlanState } from './use-plan-state';

const STEP: Record<PlanState, CloudStep> = {
  [PlanState.On]: CloudStep.Open,
  [PlanState.Loading]: CloudStep.Open,
  [PlanState.Failed]: CloudStep.Open,
  [PlanState.Off]: CloudStep.Checkout
};

export function useCloud() {
  const { session } = useApp();
  const plan = usePlanState();

  const RUN: Record<CloudStep, () => void> = {
    [CloudStep.Checkout]: () => router.push(session ? '/paywall' : '/login'),
    [CloudStep.Open]: () => router.replace('/projects')
  };

  return { step: plan === PlanState.On ? CloudStep.Open : CloudStep.Checkout, go: RUN[STEP[plan]] };
}
