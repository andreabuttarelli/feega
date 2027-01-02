import { router } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useApp } from '../app-state';
import type { Device } from '../notify/device-registry';
import { clearLastPushTap, lastPushTap, onPushTap } from '../notify/phone-notices';
import { phonePush } from '../notify/phone-push';
import { PushTarget, TapGate, type NoticeTap, type PushRoute } from '../notify/push-link';
import { AppFocus } from '../notify/viewing-reporter';

export enum PushGate {
  Waiting = 'waiting',
  Ready = 'ready'
}

const tapGate = new TapGate();

const focusOf = (state: string | null | undefined): AppFocus => (state === 'active' ? AppFocus.Active : AppFocus.Background);

const openPushRoute = (route: PushRoute): void => {
  if (route.kind === PushTarget.Thread) {
    router.navigate({ pathname: '/thread/[id]', params: { id: route.id } });

    return;
  }

  if (route.kind === PushTarget.Swipes) {
    if (route.focus) {
      router.navigate({ pathname: '/(tabs)/swipes', params: { focus: route.focus } });

      return;
    }

    router.navigate('/(tabs)/swipes');

    return;
  }

  router.navigate('/');
};

const handleTap = (tap: NoticeTap | null): void => {
  const route = tapGate.take(tap);
  if (route) {
    openPushRoute(route);
  }
};

export function usePushDevice(): Device | null {
  return useSyncExternalStore(phonePush.watch, phonePush.current, phonePush.current);
}

export function usePushSession(gate: PushGate): void {
  const { session, api } = useApp();
  const userId = session?.user.id ?? null;
  const lastUser = useRef<string | null>(null);

  phonePush.setApi(api);

  useEffect(() => {
    if (!userId) {
      lastUser.current = null;
      phonePush.reset();

      return;
    }

    if (lastUser.current === userId) {
      return;
    }

    lastUser.current = userId;
    void phonePush.register();
  }, [userId]);

  useEffect(() => {
    phonePush.setFocus(focusOf(AppState.currentState));
    const changes = AppState.addEventListener('change', (state) => {
      phonePush.setFocus(focusOf(state));
    });

    return () => {
      changes.remove();
    };
  }, []);

  useEffect(() => {
    if (gate !== PushGate.Ready) {
      return;
    }

    let alive = true;
    void lastPushTap().then(
      (tap) => {
        if (!alive || !tap) {
          return;
        }

        handleTap(tap);
        clearLastPushTap();
      },
      () => undefined
    );

    const stop = onPushTap(handleTap);

    return () => {
      alive = false;
      stop();
    };
  }, [gate]);
}
