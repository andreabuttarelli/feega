import type { SettingValue } from '../settings';

export enum InstallPolicy {
  Auto = 'auto',
  Skip = 'skip'
}

export const NO_INSTALL_ENV = 'FEEGA_NO_INSTALL';

const OFF_VALUES = new Set(['', '0', 'false']);

export function installPolicyOf(env: Record<string, string | undefined>, autoInstall: SettingValue): InstallPolicy {
  const optedOut = !OFF_VALUES.has((env[NO_INSTALL_ENV] ?? '').trim().toLowerCase());

  return optedOut || autoInstall === false ? InstallPolicy.Skip : InstallPolicy.Auto;
}
