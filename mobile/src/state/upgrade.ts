import { UpgradePhase, type Upgrade } from '../transport/types';

export enum LineAction {
  Switch = 'Switch',
  Retry = 'Retry'
}

export type Line = { text: string; action: LineAction | null; dismissible: boolean; key: string };

const WAITING_TEXT = 'Switching when this reply ends';

export const dismissKey = (agent: string | null, model: string): string => `${agent ?? ''}:${model}`;

const LINES: Partial<Record<UpgradePhase, (name: string, upgrade: Upgrade) => Omit<Line, 'key'>>> = {
  [UpgradePhase.Offered]: (name) => ({ text: `${name} is available`, action: LineAction.Switch, dismissible: true }),
  [UpgradePhase.Waiting]: () => ({ text: WAITING_TEXT, action: null, dismissible: false }),
  [UpgradePhase.Switching]: (name) => ({ text: `Switching to ${name}`, action: null, dismissible: false }),
  [UpgradePhase.Failed]: (name, upgrade) => ({ text: `Could not switch to ${name}: ${upgrade.reason ?? 'unknown error'}`, action: LineAction.Retry, dismissible: true })
};

export const lineOf = (upgrade: Upgrade, agent: string | null, dismissed: ReadonlySet<string>): Line | null => {
  const build = LINES[upgrade.phase];
  if (!build || !upgrade.to) {
    return null;
  }

  const key = dismissKey(agent, upgrade.to.id);

  return dismissed.has(key) ? null : { ...build(upgrade.to.name, upgrade), key };
};
