import { PlanState, PlanWay, type PlanProvider, type PlanRow } from '../transport/types';

export enum AccountMode {
  Out = 'out',
  Opening = 'opening',
  PasteCode = 'paste-code',
  PasteKey = 'paste-key',
  ShowCode = 'show-code',
  Checking = 'checking',
  Connected = 'connected',
  Failed = 'failed'
}

export type AccountView = {
  agent: string;
  label: string;
  mode: AccountMode;
  status: string;
  url: string | null;
  code: string | null;
  problem: string | null;
  providers?: PlanProvider[];
};

export function safeHttps(url: string | null): string | null {
  if (!url) {
    return null;
  }

  try {
    const parsed = new URL(url);

    return parsed.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

const MODE_OF: Record<PlanState, (way: PlanWay) => AccountMode> = {
  [PlanState.Out]: () => AccountMode.Out,
  [PlanState.Opening]: () => AccountMode.Opening,
  [PlanState.Waiting]: (way) => {
    if (way === PlanWay.ShowCode) {
      return AccountMode.ShowCode;
    }
    if (way === PlanWay.Key) {
      return AccountMode.PasteKey;
    }

    return AccountMode.PasteCode;
  },
  [PlanState.Checking]: () => AccountMode.Checking,
  [PlanState.In]: () => AccountMode.Connected,
  [PlanState.Failed]: () => AccountMode.Failed
};

const STATUS_OF: Record<AccountMode, string> = {
  [AccountMode.Out]: 'Not connected',
  [AccountMode.Opening]: 'Getting ready',
  [AccountMode.PasteCode]: 'Waiting for code',
  [AccountMode.PasteKey]: 'Waiting for your key',
  [AccountMode.ShowCode]: 'Waiting for sign in',
  [AccountMode.Checking]: 'Checking',
  [AccountMode.Connected]: 'Connected',
  [AccountMode.Failed]: 'Could not connect'
};

const CANCELLABLE: ReadonlySet<AccountMode> = new Set([AccountMode.Opening, AccountMode.PasteCode, AccountMode.PasteKey, AccountMode.ShowCode, AccountMode.Checking, AccountMode.Failed]);

export const canCancel = (mode: AccountMode): boolean => CANCELLABLE.has(mode);

const UNFINISHED: ReadonlySet<PlanState> = new Set([PlanState.Opening, PlanState.Waiting]);

export const unfinished = (rows: PlanRow[]): string[] => rows.filter((row) => UNFINISHED.has(row.state)).map((row) => row.agent);

export const connectedNames = (providers: PlanProvider[] | undefined): string =>
  (providers ?? []).filter((item) => item.connected).map((item) => item.label).join(', ');

export function accountView(row: PlanRow): AccountView {
  const mode = MODE_OF[row.state](row.way);
  const problem = mode === AccountMode.Failed ? row.problem ?? 'Sign in failed.' : row.problem;
  const names = connectedNames(row.providers);
  const status = mode === AccountMode.Connected && names ? names : STATUS_OF[mode];

  return {
    agent: row.agent,
    label: row.label,
    mode,
    status,
    url: safeHttps(row.url),
    code: mode === AccountMode.ShowCode ? row.code : null,
    problem,
    ...(row.providers ? { providers: row.providers } : {})
  };
}
