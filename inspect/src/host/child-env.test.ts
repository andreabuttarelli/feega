import { describe, expect, it } from 'vitest';
import { childEnvOf, claimHostEnv } from './child-env';
import type { ToolPorts } from '@feega/dev-run/tool-path';

const NOTHING_KNOWN: ToolPorts = { platform: 'darwin', list: () => [], exists: () => false };

const HOST_ONLY = {
  FEEGA_SHARE_HOST_TOKEN: 'secret',
  FEEGA_SHARE_SID: 'abcdefghij',
  FEEGA_SHARE_URL: 'https://oh.feega.app/s/abcdefghij',
  FEEGA_SHARE_EXPIRES_AT: '2026-12-06T10:00:00Z',
  FEEGA_WEB_URL: 'https://oh.feega.app',
  FEEGA_RELAY_URL: 'wss://relay.feega.link'
};

const SHARED = { PATH: '/usr/bin', DATABASE_URL: 'postgres://app', FEEGA_VM_PREVIEW: 'https://p-{port}.example', PORT: '3000' };

describe('the environment of a child process', () => {
  it.each(Object.keys(HOST_ONLY))('never carries %s', (name) => {
    expect(childEnvOf({ ...SHARED, ...HOST_ONLY }, NOTHING_KNOWN)).not.toHaveProperty(name);
  });

  it('keeps everything else, project variables included', () => {
    expect(childEnvOf({ ...SHARED, ...HOST_ONLY }, NOTHING_KNOWN)).toEqual(SHARED);
  });

  it('adds the bins of known package managers so a Dock launch finds pnpm', () => {
    const tools: ToolPorts = { ...NOTHING_KNOWN, exists: (bin) => bin === '/opt/homebrew/bin' };

    expect(childEnvOf({ ...SHARED, PATH: '/usr/bin:/bin' }, tools).PATH).toBe('/usr/bin:/bin:/opt/homebrew/bin');
  });

  it('does not touch the environment it reads', () => {
    const env = { ...SHARED, ...HOST_ONLY };

    childEnvOf(env, NOTHING_KNOWN);

    expect(env.FEEGA_SHARE_HOST_TOKEN).toBe('secret');
  });

  it('drops by the share prefix and keeps a name that only starts alike', () => {
    expect(childEnvOf({ FEEGA_SHARE_NEW_THING: 'x', FEEGA_SHAREDOC: 'y' }, NOTHING_KNOWN)).toEqual({ FEEGA_SHAREDOC: 'y' });
  });
});

describe('claiming the host environment', () => {
  it('removes the host variables from the process and hands back what was read', () => {
    const env = { ...SHARED, ...HOST_ONLY };

    const claimed = claimHostEnv(env);

    expect(env).toEqual(SHARED);
    expect(claimed).toEqual({ ...SHARED, ...HOST_ONLY });
  });
});
