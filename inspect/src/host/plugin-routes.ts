type Route = (query: URLSearchParams) => Promise<unknown>;

export type PluginsBridge = { status: (name: string) => Promise<unknown>; check: (name: string) => Promise<unknown>; refresh: () => Promise<unknown> };

const nameOf = (query: URLSearchParams) => query.get('name') ?? '';

export const pluginRoutes = (bridge: PluginsBridge): Record<string, Route> => ({
  '/plugins/status': async (query) => bridge.status(nameOf(query)),
  '/plugins/check': async (query) => bridge.check(nameOf(query)),
  '/plugins/refresh': async () => bridge.refresh()
});
