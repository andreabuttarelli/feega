import { useEffect, useState } from 'react';
import { useApp } from '../app-state';
import { persisted } from '../persisted';
import { rememberFirst } from '../state/first-message';
import { ownChatOf, projectChatId } from './chat-id';
import { KeptStatus, getKept, isKeptChat, listKept, markKeptMoved, newKeptUuid, putKept, type KeptChatRow } from './kept-chats';
import { pairKeptTurns } from './kept-list';
import { keepReplies } from './live-replies';
import { ONE_CHAT } from '../state/one-chat';
import { book } from '../transport/trail-book';
import { legOf, modeOf } from '../transport/trail-leg';
import { Result, openCloud, realClock } from './open';
import { loadPicturesFor } from './pictures';
import { CLOUD_AGENT, startInCloud, wakeOf, type Wake } from './wake';
import type { AdoptItem, Attach, SendPicture, Transport } from '../transport/types';

const STORE_KEY = 'feega.cloud-waiting';

type Reach = Pick<ReturnType<typeof useApp>, 'api' | 'enterProject'> & { names: Map<string, string> };

let reach: Reach | null = null;
const entered = new Map<string, Transport>();
const listed = new Map<string, KeptChatRow[]>();

const matchesRow = (projectId: string, row: KeptChatRow, machineChat: string): boolean => {
  if (!row.machineChat) {
    return false;
  }

  if (row.machineChat === machineChat) {
    return true;
  }

  return projectChatId(projectId, ownChatOf(row.machineChat)) === projectChatId(projectId, ownChatOf(machineChat));
};

export const wake = wakeOf({
  store: { load: () => persisted.get(STORE_KEY), save: (text) => persisted.set(STORE_KEY, text) },
  kept: {
    newId: newKeptUuid,
    save: async (projectId, uuid, turns, machineChat) => {
      const client = reach?.api();
      if (!client) {
        return KeptStatus.Failed;
      }

      const reply = await putKept(client, uuid, {
        project: projectId,
        agentName: CLOUD_AGENT,
        ...(machineChat !== undefined && { machineChat }),
        turns
      });

      return reply.status === KeptStatus.Ok ? KeptStatus.Ok : reply.status === KeptStatus.NotOffered ? KeptStatus.NotOffered : KeptStatus.Failed;
    },
    pending: async (uuid) => {
      const client = reach?.api();
      if (!client) {
        throw new Error('Could not reach the server.');
      }

      const reply = await getKept(client, uuid);
      if (reply.status === KeptStatus.NotFound || reply.status === KeptStatus.NotOffered) {
        return null;
      }

      if (reply.status !== KeptStatus.Ok) {
        throw new Error('Could not load saved chat.');
      }

      return { machineChat: reply.data.chat.machineChat, turns: pairKeptTurns(reply.data.turns) };
    },
    moved: async (uuid, machineChat, mids) => {
      const client = reach?.api();
      if (!client) {
        throw new Error('Could not reach the server.');
      }

      const reply = await markKeptMoved(client, uuid, machineChat, mids);
      if (reply.status === KeptStatus.Failed) {
        throw new Error('Could not link saved chat.');
      }
    },
    find: async (projectId, machineChat) => {
      const cached = listed.get(projectId)?.find((row) => matchesRow(projectId, row, machineChat));
      if (cached) {
        return cached.id;
      }

      const client = reach?.api();
      if (!client) {
        return null;
      }

      const reply = await listKept(client, projectId);
      if (reply.status !== KeptStatus.Ok) {
        return null;
      }

      listed.set(projectId, reply.data);

      return reply.data.find((row) => matchesRow(projectId, row, machineChat))?.id ?? null;
    }
  },
  open: (projectId) => openCloud({ api: reach!.api()!, projectId, say: () => undefined, clock: realClock }),
  enter: async (projectId) => void entered.set(projectId, await reach!.enterProject(projectId, reach!.names.get(projectId) ?? '')),
  adopt: async (projectId, messages, chat) => {
    const transport = entered.get(projectId)!;
    const client = reach?.api();
    const items: AdoptItem[] = [];
    for (const one of messages) {
      const images = await loadPicturesFor(client, one.pictures);
      items.push({ role: 'user', text: one.text, mid: one.mid, ...(images.length > 0 && { images }) });
      items.push({ role: 'agent', text: one.reply! });
    }
    const target = chat && !isKeptChat(chat) ? ownChatOf(legOf(book, chat, modeOf(ONE_CHAT)).chat) : undefined;
    const returned = await transport.adopt!(CLOUD_AGENT, items, target);
    const full = target && returned === target ? chat! : projectChatId(projectId, returned);
    if (!target) {
      rememberFirst(full, messages[0].text, messages[0].mid);
    }

    return full;
  },
  deliver: async (projectId, { chat, text, mid, pictures: ids }) => {
    const transport = entered.get(projectId)!;
    const client = reach?.api();
    const pictures: SendPicture[] = await loadPicturesFor(client, ids);
    if (chat && !isKeptChat(chat)) {
      await transport.send(ownChatOf(legOf(book, chat, modeOf(ONE_CHAT)).chat), text, { context: null, files: [], mid, ...(pictures.length > 0 && { pictures }) });

      return chat;
    }

    const made = projectChatId(projectId, await startInCloud(transport, text, mid, pictures));
    rememberFirst(made, text, mid);

    return made;
  }
});

export async function clearWake(): Promise<void> {
  entered.clear();
  listed.clear();
  reach = null;
  keepReplies([]);
  await wake.clear();
}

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
