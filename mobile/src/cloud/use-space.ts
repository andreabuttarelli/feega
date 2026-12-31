import { useEffect, useState } from 'react';
import { useApp } from '../app-state';
import { usePlanState } from '../start/use-plan-state';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { PlanState } from '../state/plan-state';
import { openSpace, type Space } from './personal';

export enum SpaceState {
  Off = 'off',
  Opening = 'opening',
  Ready = 'ready'
}

export function useSpace(): { state: SpaceState; space: Space | null } {
  const { api, linked, settled } = useApp();
  const plan = usePlanState();
  const [space, setSpace] = useState<Space | null>(null);
  const [failed, setFailed] = useState(false);
  const wanted = CLOUD_CHATS && settled && linked.length === 0 && plan === PlanState.On;

  useEffect(() => {
    const client = wanted ? api() : null;
    if (!client || space) {
      return;
    }

    let left = false;
    setFailed(false);
    void openSpace(client).then((opened) => left || (setSpace(opened), setFailed(opened === null)));

    return () => {
      left = true;
    };
  }, [wanted, api]);

  if (!wanted || failed) {
    return { state: SpaceState.Off, space: null };
  }

  return space ? { state: SpaceState.Ready, space } : { state: SpaceState.Opening, space: null };
}
