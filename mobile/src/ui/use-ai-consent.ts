import { useCallback, useEffect, useState } from 'react';
import { persisted } from '../persisted';
import { CONSENT_KEY, granting, parseGranted, withdrawing } from '../state/ai-consent';

export function useAiConsent() {
  const [granted, setGranted] = useState<string[]>([]);

  useEffect(() => {
    void persisted.get(CONSENT_KEY).then((raw) => setGranted(parseGranted(raw)));
  }, []);

  const save = useCallback((next: string[]) => {
    setGranted(next);
    void persisted.set(CONSENT_KEY, JSON.stringify(next));
  }, []);

  const allow = useCallback((provider: string) => save(granting(granted, provider)), [granted, save]);
  const withdraw = useCallback((provider: string) => save(withdrawing(granted, provider)), [granted, save]);

  return { granted, allow, withdraw };
}
