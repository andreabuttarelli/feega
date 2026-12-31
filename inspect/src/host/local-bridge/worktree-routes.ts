export type Opened = { dir: string; branch: string; project?: string } | { error: string };

export type WorktreeState = { add: (chat: string, project: string) => Promise<Opened> };

const BAD_ASK = 'A worktree needs a chat and a project.';

type Body = { chat?: unknown; project?: unknown };

export const worktreeRoutes = (state: WorktreeState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/worktree': async (_query, raw) => {
    const { chat, project } = (raw ?? {}) as Body;
    if (typeof chat !== 'string' || typeof project !== 'string' || !chat || !project) {
      return { error: BAD_ASK };
    }

    return state.add(chat, project);
  }
});
