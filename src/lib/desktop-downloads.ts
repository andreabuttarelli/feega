import { DESKTOP_DMGS, DESKTOP_LINUX, DESKTOP_WINDOWS } from '../../packages/download-links/src/links';

export { NPX_COMMAND } from '../../packages/download-links/src/links';

export type Download = { os: 'mac' | 'windows' | 'linux'; label: string; href: string };

export const DOWNLOADS: readonly Download[] = [
  { os: 'mac', label: 'Mac', href: DESKTOP_DMGS[0].href },
  { os: 'windows', label: 'Windows', href: DESKTOP_WINDOWS.href },
  { os: 'linux', label: 'Linux', href: DESKTOP_LINUX.href }
];
