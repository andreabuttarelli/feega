import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useApp } from '../app-state';
import { persisted } from '../persisted';
import { rememberFirst } from '../state/first-message';
import { ownChatOf, projectChatId } from './chat-id';
import { ONE_CHAT } from '../state/one-chat';
import { book } from '../transport/trail-book';
import { legOf, modeOf } from '../transport/trail-leg';
import { Result, openCloud, realClock } from './open';
import { useSpace } from './use-space';
import { CLOUD_AGENT, startInCloud, wakeOf, type Wake } from './wake';
import type { AdoptItem, Attach, Transport } from '../transport/types';

const STORE_KEY = 'feega.cloud-waiting';

type Reach = Pick<ReturnType<typeof useApp>, 'api' | 'enterProject'> & { names: Map<string, string> };

let reach: Reach | null = null;
const entered = new Map<string, Transport>();

export const wake = wakeOf({
  store: { load: () => persisted.get(STORE_KEY), save: (text) => persisted.set(STORE_KEY, text) },
  open: (projectId) => openCloud({ api: reach!.api()!, projectId, say: () => undefined, clock: realClock }),
  enter: async (projectId) => void entered.set(projectId, await reach!.enterProject(projectId, reach!.names.get(projectId) ?? '')),
  adopt: async (projectId, messages, chat) => {
    const transport = entered.get(projectId)!;
    const items: AdoptItem[] = messages.flatMap((one) => [
      { role: 'user' as const, text: one.text, mid: one.mid },
      { role: 'agent' as const, text: one.reply! }
    ]);
    const target = chat ? ownChatOf(legOf(book, chat, modeOf(ONE_CHAT)).chat) : undefined;
    const returned = await transport.adopt!(CLOUD_AGENT, items, target);
    const full = chat && returned === target ? chat : projectChatId(projectId, returned);
    if (!chat) {
      rememberFirst(full, messages[0].text, messages[0].mid);
    }

    return full;
  },
  deliver: async (projectId, { chat, text, mid }) => {
    const transport = entered.get(projectId)!;
    if (chat) {
      await transport.send(ownChatOf(legOf(book, chat, modeOf(ONE_CHAT)).chat), text, { context: null, files: [], mid });

      return chat;
    }

    const made = projectChatId(projectId, await startInCloud(transport, text, mid));
    rememberFirst(made, text, mid);

    return made;
  }
});

export const startThere = async ({ id, name }: { id: string; name: string }, { api, enterProject }: Omit<Reach, 'names'>, text: string, attach: Attach): Promise<string> => {
  const client = api();
  if (!client) {
    throw new Error('signed out');
  }

  reach = { api, enterProject, names: new Map(reach?.names).set(id, name) };
  const outcome = await openCloud({ api: client, projectId: id, say: () => undefined, clock: realClock });
  if (outcome.result !== Result.Ready) {
    throw new Error(outcome.result);
  }

  const transport = await enterProject(id, name);
  entered.set(id, transport);

  return projectChatId(id, await transport.start(text, { provider: CLOUD_AGENT }, attach));
};

export function useWarmSpace(): void {
  const { api, enterProject, projectOpen } = useApp();
  const { space } = useSpace();
  const id = space?.id;
  const name = space?.name;

  useEffect(() => {
    if (!id || name === undefined) {
      return;
    }

    const warm = () => {
      reach = { api, enterProject, names: new Map(reach?.names).set(id, name) };
      if (projectOpen(id)) {
        return;
      }

      void wake.warm(id);
    };

    warm();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        warm();
      }
    });

    return () => subscription.remove();
  }, [id, name, api, enterProject, projectOpen]);
}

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
