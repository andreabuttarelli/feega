import { ItemKind, NO_PROJECT, type CloudImage, type Item, type Thread } from '../transport/types';
import { ownChatOf, projectChatId } from './chat-id';
import { keptChatId, replyMidOf, type KeptChatRow, type KeptPicture, type KeptTurn } from './kept-chats';
import { CLOUD_AGENT } from './wake';

export type KeptGroup = {
  project: string;
  name: string;
  rows: KeptChatRow[];
};

export type PairedKeptTurn = {
  mid: string;
  text: string;
  reply: string;
  mids: string[];
  pictures?: KeptPicture[];
};

const timeOf = (iso: string): number => {
  const value = Date.parse(iso);

  return Number.isFinite(value) ? value : 0;
};

const matchesChat = (project: string, machineChat: string | null, chat: string): boolean => {
  if (!machineChat) {
    return false;
  }

  if (chat === machineChat) {
    return true;
  }

  return chat === projectChatId(project, ownChatOf(machineChat));
};

const matchesMachine = (thread: Thread, project: string, machineChat: string | null): boolean => matchesChat(project, machineChat, thread.id);

export function keptUuidOfChat(groups: KeptGroup[], chat: string): string | null {
  for (const group of groups) {
    const row = group.rows.find((one) => matchesChat(group.project, one.machineChat, chat));
    if (row) {
      return row.id;
    }
  }

  return null;
}

export function keptThreadOf(project: string, name: string, row: KeptChatRow): Thread {
  const updatedAt = timeOf(row.updatedAt);
  const id = row.machineChat ? projectChatId(project, ownChatOf(row.machineChat)) : keptChatId(project, row.id);

  return {
    id,
    agent: row.agentName || CLOUD_AGENT,
    title: row.title,
    last: '',
    updatedAt,
    createdAt: updatedAt,
    running: false,
    project: name,
    ...(name === NO_PROJECT && { free: true as const })
  };
}

export function mergeKept(machine: Thread[], groups: KeptGroup[]): Thread[] {
  const result = machine.map((thread) => ({ ...thread }));
  const added: Thread[] = [];

  for (const group of groups) {
    for (const row of group.rows) {
      const match = result.find((thread) => matchesMachine(thread, group.project, row.machineChat));
      if (match) {
        match.updatedAt = Math.max(match.updatedAt, timeOf(row.updatedAt));
        continue;
      }

      const duplicate = added.find((thread) => matchesMachine(thread, group.project, row.machineChat));
      if (duplicate) {
        duplicate.updatedAt = Math.max(duplicate.updatedAt, timeOf(row.updatedAt));
        continue;
      }

      added.push(keptThreadOf(group.project, group.name, row));
    }
  }

  return [...result, ...added].sort((a, b) => b.updatedAt - a.updatedAt);
}

const picturesOf = (pictures: KeptPicture[] | undefined): CloudImage[] =>
  (pictures ?? []).map((picture) => ({ cloudId: picture.id, mimeType: picture.mimeType }));

export function keptTurnsToItems(turns: Pick<KeptTurn, 'mid' | 'role' | 'text' | 'pictures'>[]): Item[] {
  const replies = new Map<string, Pick<KeptTurn, 'mid' | 'role' | 'text' | 'pictures'>>();
  const pairedMids = new Set<string>();
  const used = new Set<string>();

  for (const turn of turns) {
    if (turn.role === 'assistant') {
      replies.set(turn.mid, turn);
    }
  }

  for (const turn of turns) {
    if (turn.role === 'user') {
      pairedMids.add(replyMidOf(turn.mid));
    }
  }

  const items: Item[] = [];
  for (const turn of turns) {
    if (turn.role === 'assistant') {
      if (!pairedMids.has(turn.mid) && !used.has(turn.mid)) {
        items.push({ kind: ItemKind.Agent, text: turn.text });
      }

      continue;
    }

    const images = picturesOf(turn.pictures);
    items.push({ kind: ItemKind.User, text: turn.text, context: null, ...(images.length > 0 && { images }), mids: [turn.mid] });
    const reply = replies.get(replyMidOf(turn.mid));
    if (reply && !used.has(reply.mid)) {
      used.add(reply.mid);
      items.push({ kind: ItemKind.Agent, text: reply.text });
    }
  }

  return items;
}

export function pairKeptTurns(turns: Pick<KeptTurn, 'mid' | 'role' | 'text' | 'moved' | 'pictures'>[]): PairedKeptTurn[] {
  const pending = turns.filter((turn) => !turn.moved);
  const replies = new Map<string, Pick<KeptTurn, 'mid' | 'role' | 'text' | 'moved' | 'pictures'>>();
  const pairs: PairedKeptTurn[] = [];

  for (const turn of pending) {
    if (turn.role === 'assistant') {
      replies.set(turn.mid, turn);
    }
  }

  for (const turn of pending) {
    if (turn.role !== 'user') {
      continue;
    }

    const reply = replies.get(replyMidOf(turn.mid));
    if (!reply) {
      continue;
    }

    pairs.push({ mid: turn.mid, text: turn.text, reply: reply.text, mids: [turn.mid, reply.mid], ...(turn.pictures?.length && { pictures: turn.pictures }) });
  }

  return pairs;
}

export function withKeptTurns(history: Item[], turns: Pick<KeptTurn, 'mid' | 'role' | 'text' | 'moved' | 'pictures'>[]): Item[] {
  if (turns.length === 0) {
    return history;
  }

  if (history.length === 0) {
    return keptTurnsToItems(turns);
  }

  const seen = new Set<string>();
  const answered = new Set<string>();
  for (let index = 0; index < history.length; index += 1) {
    const item = history[index];
    if (item.kind !== ItemKind.User || !item.mids) {
      continue;
    }

    const hasReply = history[index + 1]?.kind === ItemKind.Agent;
    for (const mid of item.mids) {
      seen.add(mid);
      if (hasReply) {
        answered.add(replyMidOf(mid));
      }
    }
  }

  const missing = turns.filter((turn) => {
    if (turn.moved) {
      return false;
    }

    if (turn.role === 'user') {
      return !seen.has(turn.mid);
    }

    return !answered.has(turn.mid);
  });
  if (missing.length === 0) {
    return history;
  }

  return [...history, ...keptTurnsToItems(missing)];
}
