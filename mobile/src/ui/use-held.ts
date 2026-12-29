import { useEffect, useSyncExternalStore } from 'react';
import { heldNow, loadHeld, watchHeld } from '../state/held-first';

export function useHeld() {
  useEffect(() => void loadHeld(), []);

  return useSyncExternalStore(watchHeld, heldNow, heldNow);
}
