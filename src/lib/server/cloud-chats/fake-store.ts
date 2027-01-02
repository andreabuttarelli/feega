import type { ChatListRow, ChatPatch, ChatRow, ChatStore, NewChat, NewTurn, TurnRow } from './ports';

export type FakeChatDb = {
  chats: Map<string, ChatRow>;
  turns: TurnRow[];
  store: ChatStore;
};

export function createFakeStore(): FakeChatDb {
  const chats = new Map<string, ChatRow>();
  const turns: TurnRow[] = [];
  let nextTurnId = 1;

  const store: ChatStore = {
    async list(projectId: string, authorId: string, limit: number): Promise<ChatListRow[]> {
      const matched = [...chats.values()]
        .filter((chat) => chat.projectId === projectId && chat.createdBy === authorId)
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
        .slice(0, limit);

      return matched.map((chat) => {
        const chatTurns = turns.filter((turn) => turn.chatId === chat.id).sort((left, right) => left.id - right.id);
        const firstUser = chatTurns.find((turn) => turn.role === 'user') ?? null;
        const pending = chatTurns.filter((turn) => turn.movedAt === null).length;

        return {
          ...chat,
          firstUser: firstUser ? { mid: firstUser.mid, role: 'user', sealed: firstUser.sealed } : null,
          pending
        };
      });
    },

    async find(id: string): Promise<ChatRow | null> {
      return chats.get(id) ?? null;
    },

    async create(chat: NewChat): Promise<ChatRow> {
      const existing = chats.get(chat.id);
      if (existing) {
        return existing;
      }

      const row: ChatRow = {
        id: chat.id,
        orgId: chat.orgId,
        projectId: chat.projectId,
        createdBy: chat.createdBy,
        agentName: chat.agentName,
        machineChat: chat.machineChat,
        createdAt: chat.nowIso,
        updatedAt: chat.nowIso
      };
      chats.set(row.id, row);

      return row;
    },

    async touch(id: string, patch: ChatPatch): Promise<void> {
      const chat = chats.get(id);
      if (!chat) {
        return;
      }

      chats.set(id, {
        ...chat,
        agentName: patch.agentName !== undefined ? patch.agentName : chat.agentName,
        machineChat: patch.machineChat !== undefined ? patch.machineChat : chat.machineChat,
        updatedAt: patch.updatedAt
      });
    },

    async turns(chatId: string, limit: number): Promise<TurnRow[]> {
      return turns
        .filter((turn) => turn.chatId === chatId)
        .sort((left, right) => right.id - left.id)
        .slice(0, limit)
        .reverse();
    },

    async append(incoming: NewTurn[]): Promise<void> {
      const nowIso = new Date().toISOString();
      for (const turn of incoming) {
        const duplicate = turns.some((row) => row.chatId === turn.chatId && row.mid === turn.mid && row.role === turn.role);
        if (duplicate) {
          continue;
        }
        turns.push({
          id: nextTurnId++,
          chatId: turn.chatId,
          orgId: turn.orgId,
          mid: turn.mid,
          role: turn.role,
          authorId: turn.authorId,
          sealed: turn.sealed,
          movedAt: null,
          createdAt: nowIso
        });
      }
    },

    async markMoved(chatId: string, machineChat: string, mids: readonly string[], nowIso: string): Promise<void> {
      const chat = chats.get(chatId);
      if (chat) {
        chats.set(chatId, { ...chat, machineChat, updatedAt: nowIso });
      }

      const wanted = new Set(mids);
      for (const turn of turns) {
        if (turn.chatId === chatId && wanted.has(turn.mid) && turn.movedAt === null) {
          turn.movedAt = nowIso;
        }
      }
    },

    async remove(id: string): Promise<void> {
      chats.delete(id);
      for (let index = turns.length - 1; index >= 0; index -= 1) {
        if (turns[index].chatId === id) {
          turns.splice(index, 1);
        }
      }
    }
  };

  return { chats, turns, store };
}
