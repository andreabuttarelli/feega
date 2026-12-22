import type { AppToolsApi } from '../apps-host';

type Body = { tool?: unknown; arguments?: unknown };

const BAD_RUN = 'Running a tool needs its slug.';

export const appsRoutes = (apps: AppToolsApi): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/apps/tools': async (query) => ({ tools: await apps.findTools(query.get('query') ?? '') }),
  '/apps/triggers': async () => (apps.triggers ? apps.triggers() : { available: false, apps: [] }),
  '/apps/run': async (_query, raw) => {
    const { tool, arguments: args } = (raw ?? {}) as Body;
    if (typeof tool !== 'string') {
      return { error: BAD_RUN };
    }

    return { data: await apps.runTool(tool, (args ?? {}) as Record<string, unknown>) };
  }
});
