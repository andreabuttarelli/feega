import { ToHost, ToView } from '../../messages';

type Wire = { kind?: unknown; chat?: unknown; chats?: unknown; active?: unknown; [field: string]: unknown };

const CLAIM_WINDOW_MS = 30_000;
const CLOCK_SLACK_MS = 1000;

const STARTS: ReadonlySet<unknown> = new Set([ToHost.AiStart, ToHost.AiAdopt, ToHost.AiSend, ToHost.WelcomeStart]);

const OF_ONE_CHAT: ReadonlySet<unknown> = new Set([ToView.AiChat, ToView.AiState, ToView.AiEvent, ToView.AiChange, ToView.AiQueue, ToView.AiUpgrade]);

type Pending = { userId: string; atMs: number };

export function chatLedger(now: () => number = Date.now) {
  const owners = new Map<string, string>();
  let pending: Pending[] = [];

  const visible = (userId: string, chat: unknown): boolean => typeof chat !== 'string' || !owners.has(chat) || owners.get(chat) === userId;

  const startedAfterAsking = (updatedAt: unknown): boolean => pending.length > 0 && typeof updatedAt === 'number' && updatedAt >= pending[0].atMs - CLOCK_SLACK_MS;

  function claim(chat: string): void {
    pending = pending.filter(({ atMs }) => now() - atMs < CLAIM_WINDOW_MS);
    const next = pending.shift();
    next && owners.set(chat, next.userId);
  }

  return {
    asked(userId: string, message: Wire): void {
      if (STARTS.has(message.kind) && message.chat === undefined) {
        pending.push({ userId, atMs: now() });
      }
    },

    hears(userId: string, text: string): string | null {
      const message = JSON.parse(text) as Wire;

      if (message.kind === ToView.AiChats) {
        const rows: { id?: unknown; updatedAt?: unknown }[] = Array.isArray(message.chats) ? message.chats : [];
        rows.forEach((row) => typeof row.id === 'string' && !owners.has(row.id) && startedAfterAsking(row.updatedAt) && claim(row.id));
        const chats = rows.filter((row) => visible(userId, row.id));

        return JSON.stringify({ ...message, chats, active: visible(userId, message.active) ? message.active : null });
      }

      if (!OF_ONE_CHAT.has(message.kind) || typeof message.chat !== 'string') {
        return text;
      }

      owners.has(message.chat) || claim(message.chat);

      return visible(userId, message.chat) ? text : null;
    }
  };
}

export type ChatLedger = ReturnType<typeof chatLedger>;
