import { describe, expect, it } from 'vitest';
import { Action, Skip, decide, launchLatest, relaunchCommand, skipOf, type Context, type Exit } from './relaunch';

const CACHED = '/home/a/.npm/_npx/abc/node_modules/feega/dist/cli.cjs';

const context = (over: Partial<Context> = {}): Context => ({ current: '0.5.9', env: {}, argv: [], script: CACHED, ...over });

describe('skipOf', () => {
  const cases: [string, Partial<Context>, Skip | null][] = [
    ['a plain npx run', {}, null],
    ['the relaunched child', { env: { FEEGA_RELAUNCHED: '/tmp/ready' } }, Skip.Relaunched],
    ['FEEGA_NO_UPDATE', { env: { FEEGA_NO_UPDATE: '1' } }, Skip.OptOut],
    ['CI', { env: { CI: 'true' } }, Skip.Ci],
    ['a pinned package', { env: { npm_config_package: 'feega@0.5.9' } }, Skip.Pinned],
    ['another package pinned', { env: { npm_config_package: 'left-pad@1.0.0' } }, null],
    ['a sandbox host', { env: { FEEGA_SHARE_SID: 's', FEEGA_SHARE_HOST_TOKEN: 't', FEEGA_SHARE_URL: 'https://relay.feega.link/s' } }, Skip.Sandbox],
    ['a local checkout', { script: '/repo/npx/dist/cli.cjs' }, Skip.Checkout],
    ['help', { argv: ['--help'] }, Skip.Info],
    ['version', { argv: ['-v'] }, Skip.Info]
  ];

  it.each(cases)('%s', (_, over, expected) => {
    expect(skipOf(context(over))).toBe(expected);
  });
});

describe('decide', () => {
  it('relaunches when the registry has a newer version', () => {
    expect(decide(context(), '0.6.1')).toEqual({ action: Action.Relaunch, latest: '0.6.1' });
  });

  it('runs the current version when already latest', () => {
    expect(decide(context(), '0.5.9')).toEqual({ action: Action.Run, reason: Skip.UpToDate });
  });

  it('runs the current version when the registry gave nothing', () => {
    expect(decide(context(), null)).toEqual({ action: Action.Run, reason: Skip.NoLatest });
  });

  it('runs when the registry is older than the running version', () => {
    expect(decide(context({ current: '0.7.0' }), '0.6.1')).toEqual({ action: Action.Run, reason: Skip.UpToDate });
  });

  it('a skip reason wins over a newer version', () => {
    expect(decide(context({ env: { CI: '1' } }), '9.9.9')).toEqual({ action: Action.Run, reason: Skip.Ci });
  });
});

describe('relaunchCommand', () => {
  it('pins the latest version and forwards the args untouched', () => {
    expect(relaunchCommand('0.6.1', ['my app', '--port', '4000'], 'linux')).toEqual({ command: 'npx', args: ['-y', 'feega@0.6.1', 'my app', '--port', '4000'], shell: false });
  });

  it('quotes args with spaces on Windows, where npx runs through a shell', () => {
    expect(relaunchCommand('0.6.1', ['my app', '--no-open'], 'win32')).toEqual({ command: 'npx.cmd', args: ['-y', 'feega@0.6.1', '"my app"', '--no-open'], shell: true });
  });
});

function setup(over: { latest?: string | null; exit?: Exit; ready?: boolean; context?: Partial<Context>; fetchFails?: boolean } = {}) {
  const said: string[] = [];
  const spawned: { command: string; args: string[]; env: NodeJS.ProcessEnv }[] = [];
  const deps = {
    context: context(over.context),
    fetchLatest: async () => {
      if (over.fetchFails) {
        throw new Error('offline');
      }
      return over.latest === undefined ? '0.6.1' : over.latest;
    },
    spawn: async (command: { command: string; args: string[] }, env: NodeJS.ProcessEnv): Promise<Exit> => (spawned.push({ ...command, env }), over.exit ?? { code: 0, signal: null }),
    readyFile: '/tmp/feega-ready',
    isReady: () => over.ready ?? true,
    say: (line: string) => void said.push(line)
  };
  return { deps, said, spawned };
}

describe('launchLatest', () => {
  it('relaunches, says so once and forwards the exit code', async () => {
    const { deps, said, spawned } = setup({ exit: { code: 3, signal: null } });

    expect(await launchLatest(deps)).toBe(3);
    expect(said).toEqual(['feega: updated to 0.6.1']);
    expect(spawned[0].args).toEqual(['-y', 'feega@0.6.1']);
    expect(spawned[0].env.FEEGA_RELAUNCHED).toBe('/tmp/feega-ready');
  });

  it('turns a signal exit into 128 plus the signal number', async () => {
    const { deps } = setup({ exit: { code: null, signal: 'SIGINT' } });

    expect(await launchLatest(deps)).toBe(130);
  });

  it('starts the current version silently when the registry fails', async () => {
    const { deps, said, spawned } = setup({ fetchFails: true });

    expect(await launchLatest(deps)).toBeNull();
    expect(said).toEqual([]);
    expect(spawned).toEqual([]);
  });

  it('does not even ask the registry when a skip applies', async () => {
    const { deps, spawned } = setup({ context: { env: { FEEGA_NO_UPDATE: '1' } } });
    let asked = false;
    deps.fetchLatest = async () => ((asked = true), '9.9.9');

    expect(await launchLatest(deps)).toBeNull();
    expect(asked).toBe(false);
    expect(spawned).toEqual([]);
  });

  it('falls back with one note when npx cannot start', async () => {
    const { deps, said } = setup({ exit: 'unstartable' });

    expect(await launchLatest(deps)).toBeNull();
    expect(said).toEqual(['feega: updated to 0.6.1', 'feega: could not start 0.6.1, running 0.5.9']);
  });

  it('falls back when npx failed before the new version started', async () => {
    const { deps, said } = setup({ exit: { code: 1, signal: null }, ready: false });

    expect(await launchLatest(deps)).toBeNull();
    expect(said.at(-1)).toBe('feega: could not start 0.6.1, running 0.5.9');
  });

  it('keeps the exit code of a new version that started and then failed', async () => {
    const { deps } = setup({ exit: { code: 1, signal: null }, ready: true });

    expect(await launchLatest(deps)).toBe(1);
  });
});
