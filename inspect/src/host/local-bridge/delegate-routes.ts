import type { Choices, Delegated, Delegation } from '../ai/ai-chat';
import { Isolation } from '../ai/delegate-text';
import { HelperVerb, type HelperAction, type HelperDone } from '../ai/helper-control';

export type DelegateState = { start: (ask: Delegation) => Promise<Delegated>; choices: (from: string) => Promise<Choices>; helper: (action: HelperAction) => Promise<HelperDone> };

const BAD_ASK = 'A delegation needs a chat and a task.';

type Body = { chat?: unknown; task?: unknown; title?: unknown; isolation?: unknown; provider?: unknown; model?: unknown; effort?: unknown; helper?: unknown; action?: unknown; page?: unknown };

const verbOf = (given: unknown): HelperVerb | undefined => Object.values(HelperVerb).find((verb) => verb === given);

const textOf = (given: unknown): string | undefined => (typeof given === 'string' && given.trim() ? given.trim() : undefined);

const isolationOf = (given: unknown): Isolation => (given === Isolation.Project ? Isolation.Project : Isolation.Worktree);

export const delegateRoutes = (state: DelegateState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/delegate': async (_query, raw) => {
    const { chat, task, title, isolation, provider, model, effort, helper, action, page } = (raw ?? {}) as Body;
    if (typeof chat !== 'string' || !chat) {
      return { ok: false, error: BAD_ASK };
    }
    if (typeof helper === 'string' && helper) {
      const verb = verbOf(action);

      return verb ? state.helper({ from: chat, helper, verb, task: textOf(task), page: typeof page === 'number' ? page : undefined }) : { ok: false, error: `action is one of: ${Object.values(HelperVerb).join(', ')}.` };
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
