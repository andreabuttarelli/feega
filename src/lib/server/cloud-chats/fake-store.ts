import type { ChatListRow, ChatPatch, ChatRow, ChatStore, NewChat, NewTurn, TurnRow } from './ports';
import type { AttachWhere, NewPicture, OwnedWhere, PictureMeta, PictureRow, PictureStore } from './picture-ports';
import { canBind } from './picture-ports';

export type FakeChatDb = {
  chats: Map<string, ChatRow>;
  turns: TurnRow[];
  pictures: Map<string, PictureRow>;
  pictureStore: PictureStore;
  store: ChatStore;
};

export function createFakeStore(): FakeChatDb {
  const chats = new Map<string, ChatRow>();
  const turns: TurnRow[] = [];
  const pictures = new Map<string, PictureRow>();
  let nextTurnId = 1;

  const pictureStore: PictureStore = {
    async insert(picture: NewPicture): Promise<void> {
      pictures.set(picture.id, {
        id: picture.id,
        orgId: picture.orgId,
        projectId: picture.projectId,
        authorId: picture.authorId,
        chatId: null,
        mid: null,
        position: 0,
        mimeType: picture.mimeType,
        sealed: picture.sealed,
        usedAt: null,
        createdAt: picture.nowIso
      });
    },

    async find(id: string): Promise<PictureRow | null> {
      return pictures.get(id) ?? null;
    },

    async owned(ids: readonly string[], where: OwnedWhere): Promise<PictureRow[]> {
      return ids.flatMap((id) => {
        const row = pictures.get(id);

        return row && row.projectId === where.projectId && row.authorId === where.authorId ? [row] : [];
      });
    },

    async listOwned(projectId: string, authorId: string): Promise<PictureMeta[]> {
      return [...pictures.values()].filter((row) => row.projectId === projectId && row.authorId === authorId);
    },

    async attach(ids: readonly string[], where: AttachWhere): Promise<boolean> {
      if (new Set(ids).size !== ids.length) {
        return false;
      }

      const rows = ids.map((id) => pictures.get(id));
      if (rows.some((row) => !row || !canBind(row, where))) {
        return false;
      }

      ids.forEach((id, position) => {
        const row = pictures.get(id)!;
        if (row.chatId === null) {
          pictures.set(id, { ...row, chatId: where.chatId, mid: where.mid, position, usedAt: where.nowIso });
        }
      });

      return true;
    },

    async forChat(chatId: string): Promise<PictureMeta[]> {
      return [...pictures.values()].filter((row) => row.chatId === chatId).sort((left, right) => left.position - right.position);
    },

    async deleteUnused(beforeIso: string): Promise<number> {
      let removed = 0;
      for (const [id, row] of pictures) {
        if (row.chatId === null && row.usedAt === null && row.createdAt < beforeIso) {
          pictures.delete(id);
          removed += 1;
        }
      }

      return removed;
    }
  };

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

    async put(chat: NewChat, incoming: NewTurn[]): Promise<boolean> {
      const existing = chats.get(chat.id);
      if (existing && (existing.projectId !== chat.projectId || existing.orgId !== chat.orgId)) {
        return false;
      }

      const binds: (AttachWhere & { id: string; position: number })[] = [];
      const seen = new Set<string>();
      for (const turn of incoming) {
        const ids = turn.pictures ?? [];
        if (ids.length === 0) {
          continue;
        }
        for (let position = 0; position < ids.length; position += 1) {
          const id = ids[position];
          if (seen.has(id)) {
            return false;
          }
          seen.add(id);
          binds.push({ id, position, chatId: chat.id, mid: turn.mid, projectId: chat.projectId, authorId: turn.authorId, nowIso: turn.nowIso });
        }
      }
      for (const bind of binds) {
        const row = pictures.get(bind.id);
        if (!row || !canBind(row, bind)) {
          return false;
        }
      }

      if (existing) {
        chats.set(chat.id, { ...existing, agentName: chat.agentName, machineChat: chat.machineChat, updatedAt: chat.nowIso });
      } else {
        chats.set(chat.id, {
          id: chat.id,
          orgId: chat.orgId,
          projectId: chat.projectId,
          createdBy: chat.createdBy,
          agentName: chat.agentName,
          machineChat: chat.machineChat,
          createdAt: chat.nowIso,
          updatedAt: chat.nowIso
        });
      }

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
          createdAt: turn.nowIso
        });
      }
      for (const bind of binds) {
        const row = pictures.get(bind.id)!;
        if (row.chatId === null) {
          pictures.set(bind.id, { ...row, chatId: bind.chatId, mid: bind.mid, position: bind.position, usedAt: bind.nowIso });
        }
      }

      return true;
    },

    async turns(chatId: string, limit: number): Promise<TurnRow[]> {
      return turns
        .filter((turn) => turn.chatId === chatId)
        .sort((left, right) => right.id - left.id)
        .slice(0, limit)
        .reverse();
    },

    async append(incoming: NewTurn[]): Promise<boolean> {
      const binds: (AttachWhere & { id: string; position: number })[] = [];
      const seen = new Set<string>();
      for (const turn of incoming) {
        const ids = turn.pictures ?? [];
        if (ids.length === 0) {
          continue;
        }
        const projectId = chats.get(turn.chatId)?.projectId;
        if (!projectId) {
          return false;
        }
        for (let position = 0; position < ids.length; position += 1) {
          const id = ids[position];
          if (seen.has(id)) {
            return false;
          }
          seen.add(id);
          binds.push({ id, position, chatId: turn.chatId, mid: turn.mid, projectId, authorId: turn.authorId, nowIso: turn.nowIso });
        }
      }
      for (const bind of binds) {
        const row = pictures.get(bind.id);
        if (!row || !canBind(row, bind)) {
          return false;
        }
      }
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
          createdAt: turn.nowIso
        });
      }
      for (const bind of binds) {
        const row = pictures.get(bind.id)!;
        if (row.chatId === null) {
          pictures.set(bind.id, { ...row, chatId: bind.chatId, mid: bind.mid, position: bind.position, usedAt: bind.nowIso });
        }
      }

      return true;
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
      for (const [pictureId, row] of pictures) {
        if (row.chatId === id) {
          pictures.delete(pictureId);
        }
      }
    }
  };

  return { chats, turns, pictures, pictureStore, store };
}
