import { Phase, type Upgrade } from '../host/ai/model-upgrade';

export enum LineAction {
  Switch = 'Switch',
  Retry = 'Retry'
}

export type Line = { text: string; action: LineAction | null; dismissible: boolean; key: string };

const DISMISSED_STORAGE_KEY = 'feega.upgrade.dismissed';

const WAITING_TEXT = 'Switching when this reply ends';

export const dismissKey = (agent: string | null, model: string): string => `${agent ?? ''}:${model}`;

const LINES: Partial<Record<Phase, (name: string, upgrade: Upgrade) => Omit<Line, 'key'>>> = {
  [Phase.Offered]: (name) => ({ text: `${name} is available ·`, action: LineAction.Switch, dismissible: true }),
  [Phase.Waiting]: () => ({ text: WAITING_TEXT, action: null, dismissible: false }),
  [Phase.Switching]: (name) => ({ text: `Switching to ${name}`, action: null, dismissible: false }),
  [Phase.Failed]: (name, upgrade) => ({ text: `Could not switch to ${name}: ${upgrade.reason ?? 'unknown error'} ·`, action: LineAction.Retry, dismissible: true })
};

export const lineOf = (upgrade: Upgrade, agent: string | null, dismissed: ReadonlySet<string>): Line | null => {
  const build = LINES[upgrade.phase];
  if (!build || !upgrade.to) {
    return null;
  }
  const key = dismissKey(agent, upgrade.to.id);

  return dismissed.has(key) ? null : { ...build(upgrade.to.name, upgrade), key };
};

export const loadDismissed = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISSED_STORAGE_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
};

export const saveDismissed = (dismissed: ReadonlySet<string>): void => {
  try {
    localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify([...dismissed]));
  } catch {
    return;
  }
};
