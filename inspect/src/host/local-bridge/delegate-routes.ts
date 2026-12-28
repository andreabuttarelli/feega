import type { Choices, Delegated, Delegation } from '../ai/ai-chat';
import { Isolation } from '../ai/delegate-text';

export type DelegateState = { start: (ask: Delegation) => Promise<Delegated>; choices: (from: string) => Promise<Choices> };

const BAD_ASK = 'A delegation needs a chat and a task.';

type Body = { chat?: unknown; task?: unknown; title?: unknown; isolation?: unknown; provider?: unknown; model?: unknown; effort?: unknown };

const textOf = (given: unknown): string | undefined => (typeof given === 'string' && given.trim() ? given.trim() : undefined);

const isolationOf = (given: unknown): Isolation => (given === Isolation.Project ? Isolation.Project : Isolation.Worktree);

export const delegateRoutes = (state: DelegateState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/delegate': async (_query, raw) => {
    const { chat, task, title, isolation, provider, model, effort } = (raw ?? {}) as Body;
    if (typeof chat !== 'string' || !chat) {
      return { ok: false, error: BAD_ASK };
    }
    if (task === undefined) {
      return state.choices(chat);
    }
    if (typeof task !== 'string' || !task.trim()) {
      return { ok: false, error: BAD_ASK };
    }

    return state.start({ from: chat, task, title: typeof title === 'string' ? title : undefined, isolation: isolationOf(isolation), provider: textOf(provider), model: textOf(model), effort: textOf(effort) });
  }
});
