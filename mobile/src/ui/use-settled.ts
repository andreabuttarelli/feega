import { useCallback, useEffect, useRef } from 'react';
import { SHEET_SETTLE_MS } from './Sheet';

export function useSettled(): { settled: (run: () => void) => void; drop: () => void } {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const drop = useCallback(() => clearTimeout(timer.current), []);
  const settled = useCallback((run: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(run, SHEET_SETTLE_MS);
  }, []);
  useEffect(() => drop, [drop]);

  return { settled, drop };
}
