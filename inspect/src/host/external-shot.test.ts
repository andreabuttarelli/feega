import { describe, expect, it } from 'vitest';
import { ShotOutcome, browserTargets, externalShot, type BrowserTarget, type Launcher } from './external-shot';

const VIEWPORT = { w: 1280, h: 800 };
const PNG = Buffer.from('png-bytes');
const TIMEOUT_MS = 5000;

function fakeLauncher(installed: string[], pageError?: Error) {
  const log: string[] = [];
  const launch: Launcher = async (target: BrowserTarget) => {
    const name = target.channel;
    if (!installed.includes(name)) {
      throw new Error(`${name} is not installed`);
    }
    log.push(`launch ${name}`);

    return {
      newContext: async (viewport) => {
        log.push(`context ${viewport.width}x${viewport.height}`);

        return {
          newPage: async () => ({
            goto: async (url, options) => {
              log.push(`goto ${url} ${options.timeout}`);
              if (pageError) {
                throw pageError;
              }
            },
            screenshot: async () => PNG
          }),
          close: async () => void log.push('close context')
        };
      },
      close: async () => void log.push('close browser')
    };
  };

  return { launch, log };
}

describe('externalShot', () => {
  it('pictures another site at a phone flow size', async () => {
    const { launch, log } = fakeLauncher(['chrome']);

    await externalShot({ launch, targets: browserTargets(), timeoutMs: TIMEOUT_MS })('https://oh.feega.app/login', { w: 390, h: 844 });

    expect(log).toContain('context 390x844');
  });

  it('pictures the page with a fresh context at the flow size', async () => {
    const { launch, log } = fakeLauncher(['chrome']);

    const shot = await externalShot({ launch, targets: browserTargets(), timeoutMs: TIMEOUT_MS })('https://oh.feega.app/login', VIEWPORT);

    expect(shot).toEqual({ outcome: ShotOutcome.Picture, png: PNG.toString('base64') });
    expect(log).toEqual(['launch chrome', 'context 1280x800', 'goto https://oh.feega.app/login 5000', 'close context', 'close browser']);
  });

  it('falls back to Edge when Chrome is missing', async () => {
    const { launch, log } = fakeLauncher(['msedge']);

    const shot = await externalShot({ launch, targets: browserTargets(), timeoutMs: TIMEOUT_MS })('https://a.test/', VIEWPORT);

    expect(shot.outcome).toBe(ShotOutcome.Picture);
    expect(log[0]).toBe('launch msedge');
  });

  it('says no browser was found when none launches', async () => {
    const { launch, log } = fakeLauncher([]);

    const shot = await externalShot({ launch, targets: browserTargets(), timeoutMs: TIMEOUT_MS })('https://a.test/', VIEWPORT);

    expect(shot).toEqual({ outcome: ShotOutcome.NoBrowser, reason: 'No browser found. Install Chrome or Edge to picture pages on other sites.' });
    expect(log).toEqual([]);
  });

  it.each(['file:///etc/passwd', 'ftp://a.test/x', 'javascript:alert(1)', 'data:text/html,hi', 'not a url', '/relative'])('refuses %s without opening a browser', async (url) => {
    const { launch, log } = fakeLauncher(['chrome']);

    const shot = await externalShot({ launch, targets: browserTargets(), timeoutMs: TIMEOUT_MS })(url, VIEWPORT);

    expect(shot.outcome).toBe(ShotOutcome.Refused);
    expect(log).toEqual([]);
  });

  it('reports a page that does not load, and still closes the browser', async () => {
    const { launch, log } = fakeLauncher(['chrome'], new Error('Timeout 5000ms exceeded'));

    const shot = await externalShot({ launch, targets: browserTargets(), timeoutMs: TIMEOUT_MS })('https://slow.test/', VIEWPORT);

    expect(shot).toEqual({ outcome: ShotOutcome.Failed, reason: 'Timeout 5000ms exceeded' });
    expect(log.slice(-2)).toEqual(['close context', 'close browser']);
  });
});

describe('browserTargets', () => {
  it('tries Chrome, then Edge', () => {
    expect(browserTargets()).toEqual([{ channel: 'chrome' }, { channel: 'msedge' }]);
  });
});
