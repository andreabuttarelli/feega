import { router } from 'expo-router';
import { useApp } from '../app-state';
import { useBilling } from '../purchases/billing';
import { ofCloud } from '../transport/machines';
import { CloudStep, cloudStepOf } from './cloud-step';
import { Attempt, connectionTo, useAttach } from './use-attach';
import { useMachines } from './use-machines';

const NO_MACHINE = 'Your plan is on. Open a project in Feega Cloud and it shows up here.';

export function useCloud() {
  const { view } = useBilling();
  const { session } = useApp();
  const [machine] = ofCloud(useMachines());
  const { attempt, note, attach, say } = useAttach();
  const step = cloudStepOf(view);

  const open = () => (machine ? void attach(connectionTo(machine)) : say(NO_MACHINE));

  const RUN: Record<CloudStep, () => void> = {
    [CloudStep.Checkout]: () => router.push(session ? '/paywall' : '/login'),
    [CloudStep.Open]: open
  };

  return { step, note, busy: attempt === Attempt.Busy, go: RUN[step] };
}
