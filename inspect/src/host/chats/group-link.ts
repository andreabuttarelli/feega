import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { identitiesOf, lookForChat } from '../../../../packages/faces/src';
import { cleanRail } from '../../webview/chat-groups';
import type { Delivered, GroupCard, GroupLink, GroupReply, Member, Spent } from '../ai/group-messages';
import { DESKTOP_SETTINGS_ENV, recentsOf } from '../home/recents';
import { editorRegistry, type EditorEntry } from '../local-bridge/editors';
import { ownsChat } from '../share/chat-ledger';
import { chatsProject, indexReader } from './all-chats';

export type GroupLinkDeps = { settings: () => string | null; editors: () => EditorEntry[]; keeper?: string; send?: typeof fetch };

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

export function desktopGroupLink(keeper?: string, env: NodeJS.ProcessEnv = process.env): GroupLink | null {
  const path = env[DESKTOP_SETTINGS_ENV];

  return path ? groupLink({ settings: () => textAt(path), editors: () => editorRegistry().list(), keeper }) : null;
}

export function groupLink({ settings, editors, keeper, send = fetch }: GroupLinkDeps): GroupLink {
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

  async function answer(chat: string, handle: string): Promise<GroupReply> {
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

  return {
    mates: (chat) => groupsOf(settings()).find((group) => group.chats.includes(chat))?.chats.filter((each) => each !== chat) ?? [],
    find: async (chat) => {
      const held = await holder(chat);

      return held ? { ...held.card, open: true } : closed(chat);
    },
    deliver: async (note) => {
      const held = await holder(note.to);

      return (held && (await post<Delivered>(held.editor, '/group/deliver', note))) ?? { ok: false, error: GONE };
    },
    answer,
    spend: async (chat, run) => {
      const held = await holder(chat);

      return held ? ((await post<{ spent: Spent | null }>(held.editor, '/group/spend', { run }))?.spent ?? null) : null;
    },
    stop: async (chat, run) => {
      const held = await holder(chat);
      held && (await post(held.editor, '/group/stop', { run }));
    }
  };
}
