import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { feegaUpdate } from '../../modules/feega-update';
import { readUpdate, type UpdateInfo } from './update-info';

export enum UpdatePhase {
  Idle = 'idle',
  Waiting = 'waiting',
  Ready = 'ready'
}

type UpdateValue = {
  enabled: boolean;
  phase: UpdatePhase;
  checked: boolean;
  install: () => void;
};

const UPDATE_URL = (process.env.EXPO_PUBLIC_ANDROID_UPDATE_URL ?? '').trim();
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const HTTP_OK = 200;

const ENABLED = feegaUpdate !== null && UPDATE_URL.length > 0;

const DEFAULT_VALUE: UpdateValue = {
  enabled: false,
  phase: UpdatePhase.Idle,
  checked: false,
  install: () => {}
};

const UpdateContext = createContext<UpdateValue>(DEFAULT_VALUE);

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<UpdatePhase>(UpdatePhase.Idle);
  const [checked, setChecked] = useState(false);

  const readyRef = useRef<UpdateInfo | null>(null);
  const lastCheckRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const pendingRef = useRef(false);

  const move = useCallback((next: UpdatePhase, info: UpdateInfo | null = null) => {
    readyRef.current = info;
    setPhase(next);
  }, []);

  const runInstall = useCallback((versionCode: number) => {
    void feegaUpdate?.install(versionCode).catch(() => {
      lastCheckRef.current = null;
      move(UpdatePhase.Waiting);
    });
  }, [move]);

  const check = useCallback(async () => {
    if (!ENABLED || !feegaUpdate || busyRef.current) {
      return;
    }

    const lastCheck = lastCheckRef.current;
    if (lastCheck !== null && Date.now() - lastCheck < CHECK_INTERVAL_MS) {
      return;
    }

    busyRef.current = true;
    try {
      const response = await fetch(UPDATE_URL);
      if (response.status !== HTTP_OK) {
        return;
      }

      const json: unknown = await response.json();
      setChecked(true);

      const info = readUpdate(json, UPDATE_URL, feegaUpdate.versionCode());
      if (!info) {
        lastCheckRef.current = Date.now();
        move(UpdatePhase.Idle);
        return;
      }

      if (readyRef.current?.sha256 === info.sha256) {
        lastCheckRef.current = Date.now();
        return;
      }

      move(UpdatePhase.Waiting);
      if (!feegaUpdate.unmetered()) {
        return;
      }

      await feegaUpdate.download(info.url, info.sha256, info.versionCode);
      lastCheckRef.current = Date.now();
      move(UpdatePhase.Ready, info);
    } catch {
      return;
    } finally {
      busyRef.current = false;
    }
  }, [move]);

  const install = useCallback(() => {
    const ready = readyRef.current;
    if (!feegaUpdate || !ready) {
      return;
    }

    if (!feegaUpdate.mayInstall()) {
      pendingRef.current = true;
      feegaUpdate.askInstall();
      return;
    }

    runInstall(ready.versionCode);
  }, [runInstall]);

  useEffect(() => {
    const native = feegaUpdate;
    if (!ENABLED || !native) {
      return;
    }

    void check();

    const onState = (state: AppStateStatus) => {
      if (state === 'background') {
        const ready = readyRef.current;
        if (ready && native.mayInstall()) {
          native.waitToInstall(ready.versionCode);
        }
        return;
      }

      if (state !== 'active') {
        return;
      }

      native.cancelWait();

      if (pendingRef.current && readyRef.current && native.mayInstall()) {
        pendingRef.current = false;
        runInstall(readyRef.current.versionCode);
        return;
      }

      void check();
    };

    const subscription = AppState.addEventListener('change', onState);

    return () => subscription.remove();
  }, [check, runInstall]);

  const value: UpdateValue = {
    enabled: ENABLED,
    phase,
    checked,
    install
  };

  return createElement(UpdateContext.Provider, { value }, children);
}

export function useUpdate(): UpdateValue {
  return useContext(UpdateContext);
}
