import { describe, expect, it } from 'vitest';
import { SettingKey } from '../settings';
import { NoticeSurface, TELEMETRY_DOCS, TERMINAL_NOTICE, noticeOnce } from './telemetry-notice';

const platformOf = (telemetry: boolean = true) => {
  const memory = new Map<string, unknown>();

  return {
    stored: <T>(key: string) => memory.get(key) as T | undefined,
    store: async (key: string, value: unknown) => void memory.set(key, value),
    settings: () => ({ [SettingKey.Telemetry]: telemetry }) as never
  };
};

const ENV = {};

describe('telemetry notice', () => {
  it('shows on the first run', async () => {
    expect(await noticeOnce({ platform: platformOf(), surface: NoticeSurface.Terminal, env: ENV })).toBe(true);
  });

  it('shows once per surface', async () => {
    const platform = platformOf();
    const ask = (surface: NoticeSurface) => noticeOnce({ platform, surface, env: ENV });

    expect(await ask(NoticeSurface.Terminal)).toBe(true);
    expect(await ask(NoticeSurface.Terminal)).toBe(false);
    expect(await ask(NoticeSurface.Editor)).toBe(true);
    expect(await ask(NoticeSurface.Editor)).toBe(false);
  });

  it.each([{ FEEGA_TELEMETRY: '0' }, { DO_NOT_TRACK: '1' }, { FEEGA_INTERNAL: '1' }, { CI: 'true' }])('stays quiet when telemetry is off or automated: %j', async (env) => {
    expect(await noticeOnce({ platform: platformOf(), surface: NoticeSurface.Terminal, env })).toBe(false);
  });

  it('stays quiet when the setting is off', async () => {
    expect(await noticeOnce({ platform: platformOf(false), surface: NoticeSurface.Editor, env: ENV })).toBe(false);
  });

  it('a quiet run does not use up the notice', async () => {
    const platform = platformOf();

    await noticeOnce({ platform, surface: NoticeSurface.Terminal, env: { FEEGA_TELEMETRY: '0' } });

    expect(await noticeOnce({ platform, surface: NoticeSurface.Terminal, env: ENV })).toBe(true);
  });

  it('names the opt-out and the docs', () => {
    expect(TERMINAL_NOTICE).toContain('FEEGA_TELEMETRY=0');
    expect(TERMINAL_NOTICE).toContain(TELEMETRY_DOCS);
  });
});
