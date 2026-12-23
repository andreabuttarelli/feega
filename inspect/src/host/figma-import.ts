import type { Item } from '@feega/live-edit/design-system';
import { diffTokens } from '@feega/live-edit/token-import';
import { DiffAction, type DiffRow, type ImportRow, type ImportToken, type Skipped } from '@feega/live-edit/import-kinds';
import { FigmaStep, keyOf, type FigmaView } from './figma-view';

export { FigmaStep, keyOf, type FigmaView };

export type FigmaStatus = { team: string; connected: boolean; connectedBy: string | null; canManage: boolean };

export type ImportedTokens = { tokens: ImportToken[]; outcome: string; note?: string };

export type FigmaApi = {
  status: () => Promise<FigmaStatus>;
  connect: () => Promise<{ redirectUrl: string }>;
  tokens: (file: string) => Promise<ImportedTokens>;
};

export type WriteResult = { ok: true; count: number; skipped: Skipped[] } | { ok: false; reason: string };

enum Failure {
  NotConnected = 'not_connected',
  BadFile = 'bad_file_link',
  RateLimited = 'figma_rate_limited'
}

const UNAVAILABLE_TEXT = 'Figma could not be reached. Try again in a minute.';

const TEXT_OF_FAILURE: Record<string, string> = {
  [Failure.BadFile]: 'That is not a Figma file link.',
  [Failure.RateLimited]: 'Figma is limiting file reads for this account. Try again later.'
};


export type FigmaHostDeps = {
  api: FigmaApi | undefined;
  signedIn: () => Promise<boolean>;
  shown: (view: FigmaView) => unknown;
  openExternal: (url: string) => unknown;
  scan: () => Promise<Item[]>;
  write: (rows: ImportRow[]) => Promise<WriteResult>;
};

const SIGNED_OUT: FigmaView = { step: FigmaStep.SignedOut, team: null, connectedBy: null, canManage: false };

export function figmaHost({ api, signedIn, shown, openExternal, scan, write }: FigmaHostDeps) {
  let offered: DiffRow[] = [];
  let last: FigmaStatus | null = null;

  const base = (): Pick<FigmaView, 'team' | 'connectedBy' | 'canManage'> => ({ team: last?.team ?? null, connectedBy: last?.connectedBy ?? null, canManage: last?.canManage ?? false });

  async function status(): Promise<void> {
    if (!api || !(await signedIn())) {
      await shown(SIGNED_OUT);
      return;
    }
    try {
      last = await api.status();
      await shown({ ...base(), step: last.connected ? FigmaStep.Connected : FigmaStep.Disconnected });
    } catch {
      await shown({ ...SIGNED_OUT, step: FigmaStep.Disconnected, error: UNAVAILABLE_TEXT });
    }
  }

  async function connect(): Promise<void> {
    if (!api) {
      return;
    }
    try {
      openExternal((await api.connect()).redirectUrl);
    } catch {
      await shown({ ...base(), step: FigmaStep.Disconnected, error: UNAVAILABLE_TEXT });
    }
  }

  async function diff(file: string): Promise<void> {
    if (!api) {
      return;
    }
    try {
      const imported = await api.tokens(file);
      offered = diffTokens(imported.tokens, await scan());
      await shown({ ...base(), step: FigmaStep.Diff, rows: offered, note: imported.note });
    } catch (error) {
      const message = (error as Error).message;
      if (message === Failure.NotConnected) {
        await shown({ ...base(), step: FigmaStep.Disconnected });
        return;
      }
      await shown({ ...base(), step: FigmaStep.Connected, error: TEXT_OF_FAILURE[message] ?? UNAVAILABLE_TEXT });
    }
  }

  async function apply(keys: string[]): Promise<void> {
    const chosen = new Set(keys);
    const rows = offered.filter((row) => row.action !== DiffAction.Skip && chosen.has(keyOf(row)));
    if (!rows.length) {
      return;
    }
    const out = await write(rows.map(({ name, figma, mode }) => ({ name, value: figma, mode })));
    if (!out.ok) {
      await shown({ ...base(), step: FigmaStep.Diff, rows: offered, error: out.reason });
      return;
    }
    await shown({ ...base(), step: FigmaStep.Applied, applied: { count: out.count, kinds: rows.map(({ kind }) => kind), skipped: out.skipped } });
  }

  return { status, connect, diff, apply };
}
