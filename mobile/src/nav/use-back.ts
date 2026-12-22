import { router, usePathname } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { BackHandler } from 'react-native';
import { useApp } from '../app-state';
import { Back, backTarget } from './parent';

export function useBack() {
  const path = usePathname();
  const { demo, connected, linked } = useApp();
  const inApp = demo || connected || linked.length > 0;

  return useCallback(() => {
    const step = backTarget(path, { inApp, canGoBack: router.canGoBack() });

    if (step.kind === Back.Pop) {
      router.back();
    }

    if (step.kind === Back.Replace) {
      router.replace(step.to as never);
    }

    return step.kind !== Back.Stay;
  }, [path, inApp]);
}

export function useHardwareBack(handler: () => boolean) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', handler);

    return () => subscription.remove();
  }, [handler]);
}
