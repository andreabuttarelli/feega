import { router } from 'expo-router';
import { useApp } from '../app-state';
import { useBilling } from '../purchases/billing';
import { CloudStep, cloudStepOf } from '../start/cloud-step';
import { Art } from './Art';
import { Button, ButtonLook } from './Button';
import { ConnectPrompt } from './ConnectPrompt';

export function HomeEmpty() {
  const { connected } = useApp();
  const { view } = useBilling();

  if (connected || cloudStepOf(view) === CloudStep.Open) {
    return <ConnectPrompt />;
  }

  return (
    <Art title={'your agents,\non your phone'} line="Feega Cloud keeps them on, even with your computer closed.">
      <Button label="get Feega Cloud" onPress={() => router.push('/paywall')} />
      <Button label="use your own device" look={ButtonLook.Secondary} onPress={() => router.push('/connect')} />
    </Art>
  );
}
