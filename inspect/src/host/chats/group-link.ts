import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { identitiesOf, lookForChat } from '../../../../packages/faces/src';
import { cleanRail } from '../../webview/chat-groups';
import type { Delivered, GroupAway, GroupCard, GroupLink, GroupNote, GroupReply, Member, Spent } from '../ai/group-messages';
import { GroupCall } from '../ai/group-messages';
import { DESKTOP_SETTINGS_ENV, recentsOf } from '../home/recents';
import { editorRegistry, type EditorEntry } from '../local-bridge/editors';
import { ownsChat } from '../share/chat-ledger';
import { chatsProject, indexReader } from './all-chats';

export type GroupLinkDeps = { settings: () => string | null; editors: () => EditorEntry[]; keeper?: string; send?: typeof fetch; away?: GroupAway };

const ASK_MS = 5000;
const REPLY_WAIT_MS = 25_000;
const REPLY_MARGIN_MS = 5000;
const GONE = 'its project was closed';

const groupsOf = (settings: string | null) => {
  try {
    return cleanRail((JSON.parse(settings ?? '') as { chatRail?: unknown }).chatRail).groups;
  } catch {
    return [];
  }
};

const textAt = (path: string): string | null => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};

const errorOf = (value: unknown): string | null => {
  if (!value || typeof value !== 'object' || !('error' in value)) {
    return null;
  }
  const error = (value as { error?: unknown }).error;

  return typeof error === 'string' && error ? error : null;
};

const replyOf = (value: unknown): GroupReply => {
  if (value && typeof value === 'object' && 'reply' in value && typeof (value as { reply?: unknown }).reply === 'string') {
    return value as GroupReply;
  }

  return { error: errorOf(value) ?? GONE };
};

const deliveredOf = (value: unknown): Delivered => {
  if (value && typeof value === 'object' && 'ok' in value && (value as { ok?: unknown }).ok === true && typeof (value as { handle?: unknown }).handle === 'string') {
    return value as Delivered;
  }

  return { ok: false, error: errorOf(value) ?? GONE };
};

const spentOf = (value: unknown): Spent | null => {
  const spent = value as Partial<Spent> | null;

  return spent && typeof spent.messages === 'number' && typeof spent.stopped === 'boolean' ? (spent as Spent) : null;
};

export function desktopGroupLink(keeper?: string, env: NodeJS.ProcessEnv = process.env, away?: GroupAway): GroupLink | null {
  const path = env[DESKTOP_SETTINGS_ENV];

  return path ? groupLink({ settings: () => textAt(path), editors: () => editorRegistry().list(), keeper, away }) : null;
}

export function groupLink({ settings, editors, keeper, send = fetch, away }: GroupLinkDeps): GroupLink {
  const rows = indexReader();

  async function post<T>(editor: EditorEntry, path: string, body: unknown, waitMs = ASK_MS): Promise<T | null> {
    try {
      const reply = await send(`http://127.0.0.1:${editor.port}${path}`, { method: 'POST', headers: { authorization: `Bearer ${editor.token}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(waitMs) });

      return reply.ok ? ((await reply.json()) as T) : null;
    } catch {
      return null;
    }
  }

  async function holder(chat: string): Promise<{ editor: EditorEntry; card: GroupCard } | null> {
    const found = await Promise.all(
      editors().map(async (editor) => {
        const answer = await post<{ card: GroupCard | null }>(editor, '/group/chat', { chat });

        return answer?.card ? { editor, card: answer.card } : null;
      })
    );

    return found.find((each) => each !== null) ?? null;
  }

  const closed = (chat: string): Member | null => {
    for (const { dir } of recentsOf(settings())) {
      const project = chatsProject(dir);
      const own = project ? rows(project).filter((row) => ownsChat(row.author, keeper, keeper)) : [];
      const found = own.find((row) => row.id === chat);
      if (!project || !found) {
        continue;
      }
      const name = found.name ?? identitiesOf(own).get(chat)!.name;

      return { chat, project: project.key, projectName: basename(project.dir), name, face: found.face ?? lookForChat(chat), provider: found.agent, open: false };
    }

    return null;
  };

  async function answerHere(chat: string, handle: string): Promise<GroupReply> {
    for (;;) {
      const held = await holder(chat);
      const reply = held && (await post<GroupReply | { pending: true }>(held.editor, `/team/reply?handle=${encodeURIComponent(handle)}&waitMs=${REPLY_WAIT_MS}`, {}, REPLY_WAIT_MS + REPLY_MARGIN_MS));
      if (!reply) {
        return { error: GONE };
      }
      if (!('pending' in reply)) {
        return reply;
      }
    }
  }

  const mates = (chat: string) => groupsOf(settings()).find((group) => group.chats.includes(chat))?.chats.filter((each) => each !== chat) ?? [];

  const localFind = async (chat: string): Promise<Member | null> => {
    const held = await holder(chat);

    return held ? { ...held.card, open: true } : closed(chat);
  };

  const deliverAt = async (held: { editor: EditorEntry }, note: GroupNote): Promise<Delivered> => (await post<Delivered>(held.editor, '/group/deliver', note)) ?? { ok: false, error: GONE };

  const localDeliver = async (note: GroupNote): Promise<Delivered> => {
    const held = await holder(note.to);

    return held ? deliverAt(held, note) : { ok: false, error: GONE };
  };

  const spendAt = async (held: { editor: EditorEntry }, run: string): Promise<Spent | null> => (await post<{ spent: Spent | null }>(held.editor, '/group/spend', { run }))?.spent ?? null;

  const localSpend = async (chat: string, run: string): Promise<Spent | null> => {
    const held = await holder(chat);

    return held ? spendAt(held, run) : null;
  };

  const stopAt = async (held: { editor: EditorEntry }, run: string): Promise<void> => {
    await post(held.editor, '/group/stop', { run });
  };

  const localStop = async (chat: string, run: string): Promise<void> => {
    const held = await holder(chat);
    if (held) {
      await stopAt(held, run);
    }
  };

  const local: GroupLink = { mates, find: localFind, deliver: localDeliver, answer: answerHere, spend: localSpend, stop: localStop };
  if (!away) {
    return local;
  }

  const awayCall = async (chat: string, call: GroupCall, body: unknown): Promise<unknown | null> => await away.ask(chat, call, body).catch(() => null);

  return {
    ...local,
    find: async (chat) => {
      const here = await localFind(chat);
      if (here?.open) {
        return here;
      }

      return (await away.find(chat).catch(() => null)) ?? here;
    },
    deliver: async (note) => {
      const held = await holder(note.to);

      return held ? deliverAt(held, note) : deliveredOf(await awayCall(note.to, GroupCall.Deliver, note));
    },
    answer: async (chat, handle) => {
      const held = await holder(chat);

      return held ? answerHere(chat, handle) : replyOf(await awayCall(chat, GroupCall.Reply, { chat, handle }));
    },
    spend: async (chat, run) => {
      const held = await holder(chat);

      return held ? spendAt(held, run) : spentOf(await awayCall(chat, GroupCall.Spend, { chat, run }));
    },
    stop: async (chat, run) => {
      const held = await holder(chat);
      if (held) {
        await stopAt(held, run);
        return;
      }
      await awayCall(chat, GroupCall.Stop, { chat, run });
    },
    local
  };
}
