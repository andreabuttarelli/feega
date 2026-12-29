import { useMemo } from 'react';
import { useApp } from '../app-state';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { unstartedRows } from '../state/project-rows';
import type { Thread } from '../transport/types';
import { useHeld } from './use-held';
import { useProjects } from './use-projects';

export function useUnstarted(chats: Thread[], shown: boolean) {
  const { connected } = useApp();
  const projects = useProjects();
  const held = useHeld();

  return useMemo(() => (shown && connected ? unstartedRows({ projects, chats, held, cloud: CLOUD_CHATS }) : []), [shown, connected, projects, chats, held]);
}
