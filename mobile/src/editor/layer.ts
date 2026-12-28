import { createRef, type ReactNode } from 'react';
import { useSyncExternalStore } from 'react';
import type { WebView, WebViewProps } from 'react-native-webview';
import { Moment, held, kept, nothingHeld, type Held, type Place } from './keep';

export type Mounted = { place: Place; owner: string; route: string | undefined; epoch: number; uri: string; origins: string[]; site: string; props: WebViewProps; overlay: ReactNode; onEdgeBack: () => void };

export type Layer = { mounted: Mounted | null; visible: boolean; attached: boolean; key: number; hold: Held };

export enum Leave {
  Free = 'free',
  Keep = 'keep'
}

const webRef = createRef<WebView<object>>();
const listeners = new Set<() => void>();
let state: Layer = { mounted: null, visible: false, attached: false, key: 0, hold: nothingHeld };

const set = (next: Layer): void => {
  state = next;
  listeners.forEach((listen) => listen());
};

export const layerRef = webRef;

export const subscribe = (listen: () => void): (() => void) => {
  listeners.add(listen);

  return () => void listeners.delete(listen);
};

export const snapshot = (): Layer => state;

export const useLayer = (): Layer => useSyncExternalStore(subscribe, snapshot);

export const keptFor = (place: Place, owner: string): Mounted | null => (state.mounted !== null && state.mounted.owner === owner && kept(state.hold, place) ? state.mounted : null);

export function present(next: Mounted, visible: boolean): void {
  const sameWeb = state.mounted !== null && kept(state.hold, next.place) && state.mounted.uri === next.uri && state.mounted.epoch === next.epoch;

  set({ mounted: next, visible, attached: true, key: sameWeb ? state.key : state.key + 1, hold: held(state.hold, { moment: Moment.Opened, ...next.place }, Date.now()) });
}

export function dismiss(how: Leave): void {
  if (how === Leave.Free) {
    set({ mounted: null, visible: false, attached: false, key: state.key, hold: nothingHeld });

    return;
  }

  set({ ...state, visible: false, attached: false, hold: held(state.hold, { moment: Moment.Hidden }, Date.now()) });
}

export function freeIf(stale: (mounted: Mounted) => boolean): void {
  if (state.mounted !== null && stale(state.mounted)) {
    dismiss(Leave.Free);
  }
}

export function tick(moment: Moment.MemoryWarning | Moment.Tick): void {
  const hold = held(state.hold, { moment }, Date.now());
  if (hold === state.hold) {
    return;
  }

  set(hold === nothingHeld ? { mounted: null, visible: false, attached: false, key: state.key, hold } : { ...state, hold });
}
