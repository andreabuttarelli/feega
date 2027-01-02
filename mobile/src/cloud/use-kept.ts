import { useCallback, useRef, useState } from 'react';
import { useApp } from '../app-state';
import { Home } from '../projects';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { KeptStatus, listKept } from './kept-chats';
import { fetchGroups, type Target } from './kept-groups';
import type { KeptGroup } from './kept-list';
import { useSpace } from './use-space';

type ProjectRow = { id: string; name: string; where: Home };

export function useKeptGroups(projects: ProjectRow[]): { groups: KeptGroup[]; refresh: () => Promise<void> } {
  const { api } = useApp();
  const { space } = useSpace();
  const [groups, setGroups] = useState<KeptGroup[]>([]);
  const off = useRef(false);
  const last = useRef<KeptGroup[]>([]);

  const refresh = useCallback(async () => {
    if (!CLOUD_CHATS || off.current) {
      return;
    }

    const client = api();
    if (!client) {
      last.current = [];
      setGroups([]);

      return;
    }

    const targets: Target[] = [];
    if (space) {
      targets.push(space);
    }

    for (const project of projects) {
      if (project.where !== Home.Cloud || targets.some((one) => one.id === project.id)) {
        continue;
      }

      targets.push({ id: project.id, name: project.name });
    }

    if (targets.length === 0) {
      last.current = [];
      setGroups([]);

      return;
    }

    const result = await fetchGroups(targets, last.current, (id) => listKept(client, id));
    if (result.off) {
      off.current = true;
      last.current = [];
      setGroups([]);

      return;
    }

    last.current = result.groups;
    setGroups(result.groups);
  }, [api, space?.id, space?.name, projects]);

  return { groups, refresh };
}
