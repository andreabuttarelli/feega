import { ToView } from '../../messages';

type Wire = { kind?: unknown; chat?: unknown; chats?: unknown; active?: unknown; draft?: unknown; for?: unknown; author?: unknown; id?: unknown; [field: string]: unknown };

export type ChatLedgerOptions = {
  authorOf?: (chat: string) => string | undefined;
  fallbackOwner?: string;
};

type Visible = (chat: unknown) => boolean;
type Remember = (row: unknown) => void;
type Filter = (message: Wire, visible: Visible) => Wire | null;

const isObject = (value: unknown): value is Wire => typeof value === 'object' && value !== null;

const isFarChat = (chat: string): boolean => chat.startsWith('far:');

export const ownerVisible = (owner: string | undefined, userId: string | null | undefined): boolean => owner === undefined || owner === userId;

export const ownsChat = (author: string | null | undefined, reader: string | null | undefined, keeper?: string | null): boolean => (author ?? keeper) === (reader ?? keeper);

const rowsOf = (value: unknown): Wire[] => (Array.isArray(value) ? value.filter(isObject) : []);

const keptByChat = (value: unknown, visible: Visible): Wire[] => rowsOf(value).filter((row) => visible(row.chat));

const filterAiChats = (message: Wire, visible: Visible, remember: Remember): Wire => {
  const { draft, ...rest } = message;
  const rows = rowsOf(message.chats);
  rows.forEach((row) => remember(row));
  remember(draft);
  const chats = rows.filter((row) => visible(row.id));
  const keepDraft = isObject(draft) && visible(draft.id);

  return { ...rest, chats, active: visible(message.active) ? message.active : null, ...(keepDraft ? { draft } : {}) };
};

const proposalWords = (row: Wire, visible: Visible): Wire => {
  if (typeof row.chat !== 'string' || visible(row.chat)) {
    return row;
  }
  const rest = { ...row };
  delete rest.ask;
  delete rest.sees;

  return rest;
};

const proposalRows = (message: Wire, visible: Visible): Wire => {
  const overview = isObject(message.overview) ? message.overview : undefined;
  const decided = overview && Array.isArray(overview.decided) ? { ...overview, decided: rowsOf(overview.decided).map((row) => proposalWords(row, visible)) } : overview;

  return { ...message, proposals: rowsOf(message.proposals).map((row) => proposalWords(row, visible)), ...(decided ? { overview: decided } : {}) };
};

const cardVisible = (card: Wire, visible: Visible): boolean => typeof card.chat !== 'string' || card.chat === '' || visible(card.chat);

const FILTERS: Record<string, Filter> = {
  [ToView.AgentRuns]: (message, visible) => ({ ...message, runs: keptByChat(message.runs, visible) }),
  [ToView.Subagents]: (message, visible) => ({ ...message, subagents: keptByChat(message.subagents, visible) }),
  [ToView.Alert]: (message, visible) => (isObject(message.alert) && typeof message.alert.chat === 'string' && !visible(message.alert.chat) ? null : message),
  [ToView.Approvals]: (message, visible) => ({ ...message, approvals: keptByChat(message.approvals, visible) }),
  [ToView.Proposals]: (message, visible) => proposalRows(message, visible),
  [ToView.Swipes]: (message, visible) => ({ ...message, cards: rowsOf(message.cards).filter((card) => cardVisible(card, visible)) }),
  [ToView.SwipesChange]: (message, visible) => (isObject(message.card) && !cardVisible(message.card, visible) ? null : message)
};

export function chatLedger(options: ChatLedgerOptions = {}) {
  const { authorOf: readAuthor, fallbackOwner } = options;
  const seenAuthors = new Map<string, string>();

  const remember: Remember = (row) => {
    if (isObject(row) && typeof row.id === 'string' && typeof row.author === 'string' && row.author !== '') {
      seenAuthors.set(row.id, row.author);
    }
  };

  const visible =
    (userId: string): Visible =>
    (chat): boolean => {
      if (typeof chat !== 'string' || chat === '') {
        return true;
      }
      let author: string | undefined;
      try {
        author = readAuthor?.(chat) ?? undefined;
      } catch {
        author = undefined;
      }
      const known = author ?? seenAuthors.get(chat);
      if (isFarChat(chat) && known === undefined) {
        return false;
      }
      const owner = known ?? fallbackOwner;

      return ownerVisible(owner, userId);
    };

  const filters: Record<string, Filter> = {
    ...FILTERS,
    [ToView.AiChats]: (message, allow) => filterAiChats(message, allow, remember),
    [ToView.AiChat]: (message) => {
      if (typeof message.chat === 'string' && typeof message.author === 'string' && message.author !== '') {
        remember({ id: message.chat, author: message.author });
      }

      return message;
    }
  };

  return {
    mayWrite(userId: string, message: { kind?: unknown; chat?: unknown }): boolean {
      return typeof message.chat !== 'string' || visible(userId)(message.chat);
    },

    hears(userId: string, text: string): string | null {
      const message = JSON.parse(text) as Wire;
      const allow = visible(userId);
      const filter = typeof message?.kind === 'string' && Object.hasOwn(filters, message.kind) ? filters[message.kind] : undefined;
      const kept = filter ? filter(message, allow) : message;
      if (!kept) {
        return null;
      }
      if (typeof kept.for === 'string' && kept.for !== userId) {
        return null;
      }
      if (typeof kept.chat === 'string' && !allow(kept.chat)) {
        return null;
      }

      return kept === message ? text : JSON.stringify(kept);
    }
  };
}

export type ChatLedger = ReturnType<typeof chatLedger>;
