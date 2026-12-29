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
  readTool: (tool: string, args: Record<string, unknown>) => Promise<unknown>;
  triggers?: () => Promise<unknown>;
};

export type AppsHostDeps = {
  api: AppsApi | undefined;
  signedIn: () => Promise<boolean>;
  shown: (view: AppsView) => unknown;
  openExternal: (url: string) => unknown;
  log?: (line: string) => unknown;
};

const UNAVAILABLE_TEXT = 'Apps could not be reached. Try again in a minute.';

const TEXT_BY_CODE: Record<string, string> = {
  apps_not_configured: "Apps aren't set up on Feega yet.",
  apps_unavailable: UNAVAILABLE_TEXT,
  disconnect_in_account: 'Disconnect it from Feega on your computer.'
};

const textOf = (error: unknown): string => TEXT_BY_CODE[error instanceof Error ? error.message : ''] ?? UNAVAILABLE_TEXT;

const SIGNED_OUT: AppsView = { step: AppsStep.SignedOut, team: null, canManage: false, toolkits: [] };

function statusOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('status' in error)) {
    return undefined;
  }
  const status = (error as { status?: unknown }).status;

  return typeof status === 'number' ? status : undefined;
}

function noteFailure(error: unknown, log?: (line: string) => unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const status = statusOf(error);
  log?.(`connect apps failed${status === undefined ? '' : ` (${status})`}: ${message}`);
}

export function appsHost({ api, signedIn, shown, openExternal, log }: AppsHostDeps) {
  let last: AppsView = SIGNED_OUT;

  async function list(filter: AppFilter): Promise<void> {
    if (!api || !(await signedIn())) {
      await shown(SIGNED_OUT);
      return;
    }
    try {
      const { team, canManage, toolkits } = await api.list(filter);
      last = { step: AppsStep.Ready, team, canManage, toolkits };
    } catch (error) {
      noteFailure(error, log);
      last = { ...last, step: AppsStep.Ready, toolkits: [], error: textOf(error) };
    }
    await shown(last);
  }

  async function connect(toolkit: string): Promise<void> {
    if (!api) {
      return;
    }
    try {
      openExternal((await api.connect(toolkit)).redirectUrl);
    } catch (error) {
      noteFailure(error, log);
      await shown({ ...last, error: textOf(error) });
    }
  }

  async function disconnect(toolkit: string, filter: AppFilter): Promise<void> {
    if (!api) {
      return;
    }
    try {
      await api.disconnect(toolkit);
    } catch (error) {
      noteFailure(error, log);
      await shown({ ...last, error: textOf(error) });
      return;
    }
    await list(filter);
  }

  return { list, connect, disconnect };
}
