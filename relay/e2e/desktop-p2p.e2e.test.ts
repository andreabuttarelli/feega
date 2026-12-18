import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron, chromium, type Browser, type ElectronApplication, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newSid } from '../../packages/share-protocol/src/sid';
import { BOOT_MS, WAIT_MS, bootRelay, sleep, ticket, token, type Relay } from './rig';

const PACKAGED_APP = process.env.FEEGA_DESKTOP_APP;
const UNREACHABLE_STUN = 'stun:127.0.0.1:9';
const P2P_WAIT_MS = 20_000;
const DRIVER_SOURCE = fileURLToPath(new URL('../../desktop/test/p2p-host-driver.ts', import.meta.url));
const DRIVER_FILE = 'p2p-host-driver.cjs';
const PAGE_PATH = '/app.html';
const OFF = '0';
const ON = '1';

type Packaged = { executable: string; resources: string };

const packagedAt = (app: string): Packaged => {
  if (process.platform === 'darwin') {
    return { executable: join(app, 'Contents/MacOS/Feega'), resources: join(app, 'Contents/Resources') };
  }

  return { executable: join(app, process.platform === 'win32' ? 'Feega.exe' : 'feega'), resources: join(app, 'resources') };
};

class Driver {
  readonly lines: Record<string, unknown>[] = [];
  private readonly child: ChildProcessWithoutNullStreams;

  constructor(packaged: Packaged, config: object, env: NodeJS.ProcessEnv) {
    this.child = spawn(packaged.executable, [join(packaged.resources, 'npx', DRIVER_FILE)], {
      env: { ...process.env, FEEGA_TELEMETRY: OFF, DO_NOT_TRACK: ON, ...env, ELECTRON_RUN_AS_NODE: ON, DRIVER_CONFIG: JSON.stringify(config) }
    });
    this.child.stdout.on('data', (chunk) => String(chunk).split('\n').filter(Boolean).forEach((line) => this.lines.push(JSON.parse(line))));
    this.child.stderr.on('data', (chunk) => process.stderr.write(chunk));
  }

  has = (key: string, value?: unknown) => this.lines.some((line) => key in line && (value === undefined || line[key] === value));

  stop() {
    this.child.stdin.end();
    this.child.kill('SIGTERM');
  }
}

const lateScript = (page: Page, name: string) =>
  page.evaluate(
    (src) =>
      new Promise<number>((resolve, reject) => {
        const tag = document.createElement('script');
        tag.src = src;
        tag.onload = () => resolve((window as unknown as { lateLoaded: number }).lateLoaded);
        tag.onerror = () => reject(new Error('script failed'));
        document.head.append(tag);
      }),
    `/${name}.js`
  );

describe.skipIf(!PACKAGED_APP)('the packaged desktop app', () => {
  const packaged = packagedAt(PACKAGED_APP ?? '');
  const userData = mkdtempSync(join(tmpdir(), 'feega-desktop-p2p-'));
  let app: ElectronApplication;
  let browser: Browser;
  let relay: Relay;

  async function visit(env: NodeJS.ProcessEnv) {
    const sid = newSid();
    const origin = `http://${sid}.localhost:${relay.port}`;
    const driver = new Driver(packaged, { relayUrl: `ws://127.0.0.1:${relay.port}/host`, hostToken: await token(sid, 'host', 'host-1', 'Host'), visitorOrigin: origin }, env);
    await expect.poll(() => driver.has('ready'), { timeout: WAIT_MS * 4 }).toBe(true);

    const page = await (await browser.newContext()).newPage();
    await page.goto(`${origin}/__feega/auth?token=${await ticket(sid, 'viewer')}&next=${encodeURIComponent(PAGE_PATH)}`);

    return { driver, page };
  }

  beforeAll(async () => {
    const bundle = await build({ entryPoints: [DRIVER_SOURCE], bundle: true, write: false, platform: 'node', format: 'cjs', target: 'node20' });
    writeFileSync(join(packaged.resources, 'npx', DRIVER_FILE), bundle.outputFiles[0].text);

    relay = await bootRelay([`P2P_STUN:${UNREACHABLE_STUN}`]);
    browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
    app = await _electron.launch({ executablePath: packaged.executable, args: [`--user-data-dir=${userData}`], env: { ...process.env, FEEGA_TELEMETRY: OFF, DO_NOT_TRACK: ON } as Record<string, string> });
  }, BOOT_MS * 2);

  afterAll(async () => {
    await app?.close();
    await browser?.close();
    relay?.stop();
    rmSync(join(packaged.resources, 'npx', DRIVER_FILE), { force: true });
    rmSync(userData, { recursive: true, force: true });
  });

  it('boots from the packaged resources', async () => {
    expect(await app.evaluate(({ app: electron }) => electron.isPackaged)).toBe(true);
    await (await app.firstWindow()).waitForLoadState('domcontentloaded');
  });

  it('shares a local app and a visitor loads static files over the peer channel', async () => {
    const { driver, page } = await visit({});
    try {
      expect(driver.has('runtime', true)).toBe(true);
      expect(await page.title()).toBe('shared app');

      await expect.poll(() => driver.has('transport', 'p2p'), { timeout: P2P_WAIT_MS }).toBe(true);
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, { timeout: P2P_WAIT_MS });
      await sleep(300);

      expect(await lateScript(page, 'late')).toBe(1);
      expect(driver.has('channelRequest', '/late.js')).toBe(true);
    } finally {
      driver.stop();
    }
  }, P2P_WAIT_MS * 3);

  it('stays on the relay when FEEGA_SHARE_P2P is 0', async () => {
    const { driver, page } = await visit({ FEEGA_SHARE_P2P: OFF });
    try {
      expect(driver.has('runtime', false)).toBe(true);
      expect(await page.title()).toBe('shared app');

      await sleep(1500);
      expect(await lateScript(page, 'plain')).toBe(1);
      expect(driver.has('transport')).toBe(false);
    } finally {
      driver.stop();
    }
  }, P2P_WAIT_MS * 2);
});
