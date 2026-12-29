import { useEffect, useState } from 'react';
import { useApp } from '../app-state';
import { persisted } from '../persisted';
import { rememberFirst } from '../state/first-message';
import { ownChatOf, projectChatId } from './chat-id';
import { openCloud, realClock } from './open';
import { wakeOf, type Wake } from './wake';
import type { Transport } from '../transport/types';

const STORE_KEY = 'feega.cloud-waiting';
const DEFAULT_PROVIDER = 'claude';

type Reach = Pick<ReturnType<typeof useApp>, 'api' | 'enterProject'> & { names: Map<string, string> };

let reach: Reach | null = null;
const entered = new Map<string, Transport>();

export const wake = wakeOf({
  store: { load: () => persisted.get(STORE_KEY), save: (text) => persisted.set(STORE_KEY, text) },
  open: (projectId) => openCloud({ api: reach!.api()!, projectId, say: () => undefined, clock: realClock }),
  enter: async (projectId) => void entered.set(projectId, await reach!.enterProject(projectId, reach!.names.get(projectId) ?? '')),
  deliver: async (projectId, { chat, text, mid }) => {
    const transport = entered.get(projectId)!;
    if (chat) {
      await transport.send(ownChatOf(chat), text, { context: null, files: [], mid });

      return chat;
    }

    const made = projectChatId(projectId, await transport.start(text, { provider: DEFAULT_PROVIDER }, { context: null, files: [], mid }));
    rememberFirst(made, text, mid);

    return made;
  }
});

export function useWake(project: { id: string; name: string } | null): Wake | null {
  const { api, enterProject } = useApp();
  const [, setTick] = useState(0);
  const id = project?.id;

  useEffect(() => {
    if (!project) {
      return;
    }

    reach = { api, enterProject, names: new Map(reach?.names).set(project.id, project.name) };
    void wake.load();
    void enterProject(project.id, project.name).catch(() => undefined);

    return wake.watch(() => setTick((tick) => tick + 1));
  }, [id]);

  return project ? wake.of(project.id) : null;
}
