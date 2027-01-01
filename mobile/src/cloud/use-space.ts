import { useEffect, useState } from 'react';
import { useApp } from '../app-state';
import { usePlanState } from '../start/use-plan-state';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { PlanState } from '../state/plan-state';
import { openSpace, type Space } from './personal';

const RETRY_MS = 10_000;

export enum SpaceState {
  Off = 'off',
  Opening = 'opening',
  Ready = 'ready'
}

export function useSpace(): { state: SpaceState; space: Space | null } {
  const { api, away } = useApp();
  const plan = usePlanState();
  const [space, setSpace] = useState<Space | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const wanted = CLOUD_CHATS && away && plan === PlanState.On;

  useEffect(() => {
    const client = wanted ? api() : null;
    if (!client || space) {
      return;
    }

    let left = false;
    void openSpace(client).then((opened) => left || (setSpace(opened), setFailed(opened === null)));

    return () => {
      left = true;
    };
  }, [wanted, api, attempt]);

  useEffect(() => {
    if (!failed) {
      return;
    }
    if (!wanted) {
      setFailed(false);

      return;
    }

    const again = setTimeout(() => (setFailed(false), setAttempt((tries) => tries + 1)), RETRY_MS);

    return () => clearTimeout(again);
  }, [wanted, failed]);

  if (!wanted || failed) {
    return { state: SpaceState.Off, space: null };
  }

  return space ? { state: SpaceState.Ready, space } : { state: SpaceState.Opening, space: null };
}
