import type { Delegated, Delegation } from '../ai/ai-chat';
import { Isolation } from '../ai/delegate-text';

export type DelegateState = { start: (ask: Delegation) => Promise<Delegated> };

const BAD_ASK = 'A delegation needs a chat and a task.';

type Body = { chat?: unknown; task?: unknown; title?: unknown; isolation?: unknown };

const isolationOf = (given: unknown): Isolation => (given === Isolation.Project ? Isolation.Project : Isolation.Worktree);

export const delegateRoutes = (state: DelegateState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/delegate': async (_query, raw) => {
    const { chat, task, title, isolation } = (raw ?? {}) as Body;
    if (typeof chat !== 'string' || typeof task !== 'string' || !chat || !task.trim()) {
      return { ok: false, error: BAD_ASK };
    }

    return state.start({ from: chat, task, title: typeof title === 'string' ? title : undefined, isolation: isolationOf(isolation) });
  }
});
