import { SettingKey } from '../settings';
import { TELEMETRY_DOCS_URL } from '../telemetry-docs';
import { Stored, type Platform } from './platform';
import { automated, optedOut } from './usage';

export const TELEMETRY_DOCS = TELEMETRY_DOCS_URL.replace(/^https:\/\//, '').replace(/\/$/, '');

export const TERMINAL_NOTICE = `feega: sends anonymous usage stats (no code or file names). Turn off: FEEGA_TELEMETRY=0 · ${TELEMETRY_DOCS}`;

export const EDITOR_NOTICE = 'Feega sends anonymous usage stats (no code or file names).';

export enum NoticeSurface {
  Terminal = 'terminal',
  Editor = 'editor'
}

const STORED_BY_SURFACE: Record<NoticeSurface, Stored> = {
  [NoticeSurface.Terminal]: Stored.TelemetryNoticeTerminal,
  [NoticeSurface.Editor]: Stored.TelemetryNoticeEditor
};

type Noticing = Pick<Platform, 'stored' | 'store' | 'settings'>;

type Ask = { platform: Noticing; surface: NoticeSurface; env: NodeJS.ProcessEnv };

export async function noticeOnce({ platform, surface, env }: Ask): Promise<boolean> {
  const key = STORED_BY_SURFACE[surface];

  if (optedOut(env) || automated(env) || platform.settings()[SettingKey.Telemetry] === false) {
    return false;
  }
  if (platform.stored(key) === true) {
    return false;
  }

  await platform.store(key, true);

  return true;
}
