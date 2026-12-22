import { router, usePathname } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { BackHandler } from 'react-native';
import { useApp } from '../app-state';
import { Back, backTarget, parentOf } from './parent';

export function useBack() {
  const path = usePathname();
  const { demo, connected, linked, session } = useApp();
  const signedIn = session !== null;
  const inApp = demo || connected || linked.length > 0;

  const hasParent = parentOf(path, { inApp, signedIn }) !== null;

  const go = useCallback(() => {
    const step = backTarget(path, { inApp, signedIn, canGoBack: router.canGoBack() });

    if (step.kind === Back.Pop) {
      router.back();
    }

    if (step.kind === Back.Replace) {
      router.replace(step.to as never);
    }

    return step.kind !== Back.Stay;
  }, [path, inApp, signedIn]);

  return { go, hasParent };
}

export function useHardwareBack(handler: () => boolean) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', handler);

    return () => subscription.remove();
  }, [handler]);
}
