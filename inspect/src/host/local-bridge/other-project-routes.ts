import type { ListResult, LookOptions, LookResult } from '../ai/other-projects';

export type OtherProjectsState = {
  list: (chat?: string) => ListResult;
  look: (chat: string, project: string, options: LookOptions) => Promise<LookResult>;
};

const BAD_ASK = 'Looking in another project needs a chat.';

type Body = { chat?: unknown; project?: unknown; path?: unknown; search?: unknown };

export const otherProjectRoutes = (state: OtherProjectsState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/other-projects': async (_query, raw) => {
    const { chat, project, path, search } = (raw ?? {}) as Body;
    if (typeof project !== 'string' || !project.trim()) {
      return state.list(typeof chat === 'string' && chat ? chat : undefined);
    }
    if (typeof chat !== 'string' || !chat) {
      return { error: BAD_ASK };
    }

    const options: LookOptions = {
      ...(typeof path === 'string' && path ? { path } : {}),
      ...(typeof search === 'string' && search ? { search } : {})
    };

    return state.look(chat, project, options);
  }
});
