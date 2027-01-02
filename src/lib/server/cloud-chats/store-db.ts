import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatListRow, ChatPatch, ChatRow, ChatStore, NewChat, NewTurn, TurnRole, TurnRow } from './ports';

const CHAT_COLUMNS = 'id, org_id, project_id, created_by, agent_name, machine_chat, created_at, updated_at';
const TURN_COLUMNS = 'id, chat_id, org_id, mid, role, author_id, sealed, moved_at, created_at';

type RawChat = {
  id: string;
  org_id: string;
  project_id: string;
  created_by: string;
  agent_name: string | null;
  machine_chat: string | null;
  created_at: string;
  updated_at: string;
};

type RawTurn = {
  id: number;
  chat_id: string;
  org_id: string;
  mid: string;
  role: TurnRole;
  author_id: string | null;
  sealed: string;
  moved_at: string | null;
  created_at: string;
};

type RawListed = RawChat & { first_mid: string | null; first_sealed: string | null; pending: number };

const toChat = (row: RawChat): ChatRow => ({
  id: row.id,
  orgId: row.org_id,
  projectId: row.project_id,
  createdBy: row.created_by,
  agentName: row.agent_name,
  machineChat: row.machine_chat,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const toTurn = (row: RawTurn): TurnRow => ({
  id: row.id,
  chatId: row.chat_id,
  orgId: row.org_id,
  mid: row.mid,
  role: row.role,
  authorId: row.author_id,
  sealed: row.sealed,
  movedAt: row.moved_at,
  createdAt: row.created_at
});

function mustOk(error: { message: string } | null): void {
  if (error) {
    throw new Error('cloud_chats_db_error');
  }
}

export function supabaseChats(db: SupabaseClient): ChatStore {
  return {
    async list(projectId: string, authorId: string, limit: number): Promise<ChatListRow[]> {
      const { data, error } = await db.rpc('cloud_chat_list', { p_project: projectId, p_author: authorId, p_limit: limit });
      mustOk(error);

      return ((data ?? []) as RawListed[]).map((row) => ({
        ...toChat(row),
        firstUser: row.first_mid && row.first_sealed ? { mid: row.first_mid, role: 'user', sealed: row.first_sealed } : null,
        pending: Number(row.pending)
      }));
    },

    async find(id: string): Promise<ChatRow | null> {
      const { data, error } = await db.from('cloud_chats').select(CHAT_COLUMNS).eq('id', id).maybeSingle();
      mustOk(error);

      return data ? toChat(data as RawChat) : null;
    },

    async create(chat: NewChat): Promise<ChatRow> {
      const { error } = await db.from('cloud_chats').upsert(
        {
          id: chat.id,
          org_id: chat.orgId,
          project_id: chat.projectId,
          created_by: chat.createdBy,
          agent_name: chat.agentName,
          machine_chat: chat.machineChat,
          created_at: chat.nowIso,
          updated_at: chat.nowIso
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
      mustOk(error);

      const stored = await this.find(chat.id);
      if (!stored) {
        throw new Error('cloud_chats_db_error');
      }

      return stored;
    },

    async touch(id: string, patch: ChatPatch): Promise<void> {
      const update: Record<string, unknown> = { updated_at: patch.updatedAt };
      if (patch.agentName !== undefined) {
        update.agent_name = patch.agentName;
      }
      if (patch.machineChat !== undefined) {
        update.machine_chat = patch.machineChat;
      }

      const { error } = await db.from('cloud_chats').update(update).eq('id', id);
      mustOk(error);
    },

    async put(chat: NewChat, turns: NewTurn[]): Promise<boolean> {
      const payload = turns.map((turn) => ({
        mid: turn.mid,
        role: turn.role,
        sealed: turn.sealed,
        pictures: turn.pictures ?? []
      }));
      const { data, error } = await db.rpc('cloud_chat_save', {
        p_chat_id: chat.id,
        p_org_id: chat.orgId,
        p_project_id: chat.projectId,
        p_author_id: chat.createdBy,
        p_agent_name: chat.agentName,
        p_machine_chat: chat.machineChat,
        p_now: chat.nowIso,
        p_turns: payload
      });
      mustOk(error);

      return data === true;
    },

    async turns(chatId: string, limit: number): Promise<TurnRow[]> {
      const { data, error } = await db
        .from('cloud_chat_turns')
        .select(TURN_COLUMNS)
        .eq('chat_id', chatId)
        .order('id', { ascending: false })
        .limit(limit);
      mustOk(error);

      return ((data ?? []) as RawTurn[]).map(toTurn).reverse();
    },

    async append(turns: NewTurn[]): Promise<boolean> {
      if (!turns.length) {
        return true;
      }

      const first = turns[0];
      const payload = turns.map((turn) => ({
        mid: turn.mid,
        role: turn.role,
        sealed: turn.sealed,
        pictures: turn.pictures ?? []
      }));
      const { data, error } = await db.rpc('cloud_chat_append', {
        p_chat_id: first.chatId,
        p_org_id: first.orgId,
        p_author_id: first.authorId,
        p_now: first.nowIso,
        p_turns: payload
      });
      mustOk(error);

      return data === true;
    },

    async markMoved(chatId: string, machineChat: string, mids: readonly string[], nowIso: string): Promise<void> {
      const chatRes = await db.from('cloud_chats').update({ machine_chat: machineChat, updated_at: nowIso }).eq('id', chatId);
      mustOk(chatRes.error);

      const turnRes = await db
        .from('cloud_chat_turns')
        .update({ moved_at: nowIso })
        .eq('chat_id', chatId)
        .in('mid', [...mids])
        .is('moved_at', null);
      mustOk(turnRes.error);
    },

    async remove(id: string): Promise<void> {
      const { error } = await db.from('cloud_chats').delete().eq('id', id);
      mustOk(error);
    }
  };
}
