import { AppsStep, type AppFilter, type AppToolkit, type AppsView } from './apps-view';

export type AppsListing = { team: string; canManage: boolean; toolkits: AppToolkit[] };

export type AppsApi = {
  list: (filter: AppFilter) => Promise<AppsListing>;
  connect: (toolkit: string) => Promise<{ redirectUrl: string }>;
  disconnect: (toolkit: string) => Promise<unknown>;
};

export type AppToolsApi = {
  findTools: (query: string) => Promise<unknown[]>;
  runTool: (tool: string, args: Record<string, unknown>) => Promise<unknown>;
};

export type AppsHostDeps = {
  api: AppsApi | undefined;
  signedIn: () => Promise<boolean>;
  shown: (view: AppsView) => unknown;
  openExternal: (url: string) => unknown;
};

const UNAVAILABLE_TEXT = 'Apps could not be reached. Try again in a minute.';

const SIGNED_OUT: AppsView = { step: AppsStep.SignedOut, team: null, canManage: false, toolkits: [] };

export function appsHost({ api, signedIn, shown, openExternal }: AppsHostDeps) {
  let last: AppsView = SIGNED_OUT;

  async function list(filter: AppFilter): Promise<void> {
    if (!api || !(await signedIn())) {
      await shown(SIGNED_OUT);
      return;
    }
    try {
      const { team, canManage, toolkits } = await api.list(filter);
      last = { step: AppsStep.Ready, team, canManage, toolkits };
    } catch {
      last = { ...last, step: AppsStep.Ready, toolkits: [], error: UNAVAILABLE_TEXT };
    }
    await shown(last);
  }

  async function connect(toolkit: string): Promise<void> {
    if (!api) {
      return;
    }
    try {
      openExternal((await api.connect(toolkit)).redirectUrl);
    } catch {
      await shown({ ...last, error: UNAVAILABLE_TEXT });
    }
  }

  async function disconnect(toolkit: string, filter: AppFilter): Promise<void> {
    if (!api) {
      return;
    }
    try {
      await api.disconnect(toolkit);
    } catch {
      await shown({ ...last, error: UNAVAILABLE_TEXT });
      return;
    }
    await list(filter);
  }

  return { list, connect, disconnect };
}
